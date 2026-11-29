import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  RealtimeClient,
  mergeLiveMessages,
  payloadToEvent,
  validateRealtimeMessage,
} from "./client.js";

class FakeSocket {
  constructor() {
    this.readyState = 0;
    this.sent = [];
  }
  send(data) {
    this.sent.push(JSON.parse(data));
  }
  close() {
    this.readyState = 3;
    this.onclose?.();
  }
  open() {
    this.readyState = 1;
    this.onopen?.();
  }
  receive(message) {
    this.onmessage?.({ data: JSON.stringify(message) });
  }
}

const envelope = (type, payload, extra = {}) => ({
  id: `m-${Math.random()}`,
  type,
  schema_version: "1.0",
  timestamp: "2026-11-29T00:00:00Z",
  sequence: 1,
  payload,
  ...extra,
});

describe("validateRealtimeMessage", () => {
  it("accepts well-formed event messages", () => {
    const message = envelope("event_created", { event_id: 7 });
    expect(validateRealtimeMessage(message)).toBe(message);
  });

  it("rejects untrusted or malformed payloads", () => {
    expect(validateRealtimeMessage(null)).toBeNull();
    expect(validateRealtimeMessage({ type: "event_created" })).toBeNull();
    expect(
      validateRealtimeMessage(envelope("event_created", { event_id: "x" }, { schema_version: "9.9" }))
    ).toBeNull();
    expect(validateRealtimeMessage(envelope("event_created", {}))).toBeNull();
  });
});

describe("payloadToEvent / mergeLiveMessages", () => {
  const created = (id, seq, extra = {}) =>
    envelope(
      "event_created",
      {
        event_id: id,
        title: `Event ${id}`,
        category: "natural_disaster",
        country_code: "JP",
        severity: 6,
        importance: 7,
        confidence: 0.8,
        status: "ongoing",
        location_precision: "exact",
        coordinates: { lat: 35.68, lng: 139.69 },
        event_sequence: seq,
        ...extra,
      },
      { sequence: seq }
    );

  it("maps coordinates only from the payload contract", () => {
    const event = payloadToEvent(created(1, 1).payload);
    expect(event.latitude).toBe(35.68);
    expect(payloadToEvent({ event_id: 2, coordinates: null }).latitude).toBeNull();
  });

  it("prepends creations, updates in place, removes withdrawals, dedupes", () => {
    let rows = mergeLiveMessages([], [created(1, 1), created(2, 2)]);
    expect(rows.map((row) => row.id)).toEqual([2, 1]);

    const update = envelope(
      "event_importance_changed",
      { ...created(1, 3).payload, importance: 9.5 },
      { sequence: 3 }
    );
    rows = mergeLiveMessages(rows, [update]);
    expect(rows.map((row) => row.id)).toEqual([2, 1]); // position preserved
    expect(rows[1].importance).toBe(9.5);

    rows = mergeLiveMessages(rows, [update]); // same message again
    expect(rows).toHaveLength(2);

    const withdrawn = envelope("event_withdrawn", { event_id: 2 }, { sequence: 4 });
    rows = mergeLiveMessages(rows, [withdrawn]);
    expect(rows.map((row) => row.id)).toEqual([1]);
  });
});

describe("RealtimeClient", () => {
  let sockets;
  let received;
  let statuses;
  let client;

  beforeEach(() => {
    vi.useFakeTimers();
    sockets = [];
    received = [];
    statuses = [];
    client = new RealtimeClient({
      url: "ws://test.local/api/realtime/ws",
      socketFactory: () => {
        const socket = new FakeSocket();
        sockets.push(socket);
        return socket;
      },
      onMessage: (message) => received.push(message),
      onStatus: (status) => statuses.push(status),
      fetchMissed: async (sinceSeq) => ({
        latest_seq: 3,
        messages: [
          envelope("event_created", { event_id: 9, event_sequence: 2 }, { id: "missed-1", sequence: 2 }),
          envelope("event_updated", { event_id: 9, event_sequence: 3 }, { id: "missed-2", sequence: 3 }),
        ].filter((message) => message.sequence > sinceSeq),
      }),
    });
  });

  afterEach(() => {
    client.close();
    vi.useRealTimers();
  });

  it("connects, reports live, and answers server messages", async () => {
    client.connect();
    expect(statuses).toContain("connecting");
    sockets[0].open();
    await vi.waitFor(() => expect(client.status).toBe("live"));
    sockets[0].receive(envelope("event_created", { event_id: 5, event_sequence: 1 }));
    expect(received).toHaveLength(1);
    expect(client.lastSeq).toBe(1);
  });

  it("suppresses duplicate and stale event sequences", () => {
    client.connect();
    sockets[0].open();
    const message = envelope("event_created", { event_id: 5, event_sequence: 4 }, { id: "dup-1", sequence: 4 });
    sockets[0].receive(message);
    sockets[0].receive(message);
    sockets[0].receive(
      envelope("event_updated", { event_id: 5, event_sequence: 2 }, { id: "stale-1", sequence: 2 })
    );
    expect(received).toHaveLength(1);
  });

  it("reconnects with backoff and recovers missed updates in order", async () => {
    client.connect();
    sockets[0].open();
    await vi.waitFor(() => expect(client.status).toBe("live"));
    sockets[0].receive(envelope("event_created", { event_id: 9, event_sequence: 1 }, { sequence: 1 }));
    expect(client.lastSeq).toBe(1);

    sockets[0].close();
    expect(client.status).toBe("reconnecting");
    await vi.advanceTimersByTimeAsync(1000);
    expect(sockets).toHaveLength(2);

    sockets[1].open();
    await vi.waitFor(() => expect(client.status).toBe("live"));
    // resume was sent and both missed messages were delivered in order
    expect(sockets[1].sent.some((frame) => frame.type === "resume")).toBe(true);
    const recoveredIds = received.slice(1).map((message) => message.id);
    expect(recoveredIds).toEqual(["missed-1", "missed-2"]);
    expect(client.lastSeq).toBe(3);
  });

  it("drops unparseable frames without breaking the connection", () => {
    client.connect();
    sockets[0].open();
    sockets[0].onmessage({ data: "not json{" });
    sockets[0].onmessage({ data: JSON.stringify({ type: "event_created", schema_version: "2.0", payload: {} }) });
    expect(received).toHaveLength(0);
    expect(client.status).toBe("live");
  });

  it("stops reconnecting after an explicit close", async () => {
    client.connect();
    sockets[0].open();
    await vi.waitFor(() => expect(client.status).toBe("live"));
    client.close();
    expect(client.status).toBe("closed");
    await vi.advanceTimersByTimeAsync(60000);
    expect(sockets).toHaveLength(1);
  });
});
