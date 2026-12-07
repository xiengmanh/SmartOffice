import { WorkupMqttClient } from '../core/mqtt-client';

export interface DeviceMessage<T = unknown> {
  deviceCode: string;
  sentAt?: string;
  data: T;
}

/** Topic contract: office/devices/{deviceCode}/control, office/devices/{deviceCode}/telemetry, office/{group}/telemetry, office/rfid/scan. */
export class IoTConnector {
  constructor(private readonly mqtt: WorkupMqttClient) {}

  controlDevice<T>(deviceCode: string, data: T): Promise<void> {
    this.assertDeviceCode(deviceCode);
    return this.mqtt.publish(this.mqtt.topic('devices', deviceCode, 'control'), { ...asRecord(data), sentAt: new Date().toISOString() }, { qos: 1 });
  }

  /**
   * Telemetry on `{prefix}/devices/{deviceCode}/telemetry` (device topic) and `{prefix}/{group}/telemetry` (group topic).
   * On a device topic the deviceCode always comes from the topic, never from the payload: the broker ACL authorises the
   * topic, so a payload claiming another deviceCode must not be able to impersonate that device.
   * Handler errors (sync or async) are contained so one bad message cannot crash the host process.
   */
  subscribeTelemetry<T>(handler: (message: DeviceMessage<T>, topic: string) => void | Promise<void>): void {
    const deviceTopic = this.mqtt.topic('devices', '+', 'telemetry');
    const groupTopic = this.mqtt.topic('+', 'telemetry');
    const onMessage = (topic: string, payload: Buffer) => {
      let data: T;
      try { data = JSON.parse(payload.toString()) as T; } catch { return; /* Ignore malformed device messages. */ }
      const parts = topic.split('/');
      const fromTopic = parts[parts.length - 2];
      const isDeviceTopic = parts.length >= 4 && parts[parts.length - 3] === 'devices';
      const payloadDeviceCode = !isDeviceTopic && data && typeof data === 'object' && 'deviceCode' in data
        ? String((data as { deviceCode: unknown }).deviceCode)
        : fromTopic;
      safeCall(() => handler({ deviceCode: payloadDeviceCode, sentAt: new Date().toISOString(), data }, topic));
    };
    this.mqtt.subscribe(deviceTopic, onMessage);
    this.mqtt.subscribe(groupTopic, onMessage);
  }

  subscribeRfid(handler: (scan: { rfidCardId: string; roomId?: number }) => void | Promise<void>): void {
    this.mqtt.subscribe(this.mqtt.topic('rfid', 'scan'), (_topic, payload) => {
      let scan: any;
      try { scan = JSON.parse(payload.toString()); } catch { return; /* Ignore malformed scans. */ }
      if (scan && typeof scan.rfidCardId === 'string' && scan.rfidCardId.length > 0) safeCall(() => handler(scan));
    });
  }

  private assertDeviceCode(code: string): void {
    if (!/^[a-zA-Z0-9_-]+$/.test(code)) throw new Error('Invalid device code');
  }
}

/** Runs a message handler without letting a thrown error or rejected promise escape into the MQTT event loop. */
function safeCall(run: () => void | Promise<void>): void {
  try {
    const result = run();
    if (result && typeof (result as Promise<void>).catch === 'function') (result as Promise<void>).catch((error) => console.error('[workup] handler error:', (error as Error)?.message ?? error));
  } catch (error) {
    console.error('[workup] handler error:', (error as Error)?.message ?? error);
  }
}

function asRecord(value: unknown): Record<string, unknown> {
  if (value && typeof value === 'object' && !Array.isArray(value)) return value as Record<string, unknown>;
  return { value };
}
