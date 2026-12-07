import * as mqtt from 'mqtt';
import { WorkupConfig } from './workup-config';

/**
 * Small MQTT wrapper shared by server-side services and Node based device gateways.
 * Smart Office integration: pass an existing mqtt.js client as `sharedClient` to reuse the host application's single
 * broker connection (no second connection). A shared client is never ended by close(); only this wrapper's listeners are removed.
 */
export class WorkupMqttClient {
  private client?: mqtt.MqttClient;
  private readonly ownsClient: boolean;
  private readonly listeners: Array<(topic: string, payload: Buffer) => void> = [];

  constructor(private readonly config: WorkupConfig, sharedClient?: mqtt.MqttClient) {
    this.client = sharedClient;
    this.ownsClient = !sharedClient;
  }

  connect(): Promise<void> {
    if (this.client?.connected) return Promise.resolve();
    if (this.client) return new Promise((resolve, reject) => {
      this.client!.once('connect', () => resolve());
      this.client!.once('error', reject);
    });

    this.client = mqtt.connect(this.config.mqttUrl, {
      clientId: this.config.clientId,
      username: this.config.username,
      password: this.config.password,
      reconnectPeriod: this.config.reconnectPeriodMs,
      connectTimeout: this.config.connectTimeoutMs,
    });
    return new Promise((resolve, reject) => {
      this.client!.once('connect', () => resolve());
      this.client!.once('error', reject);
    });
  }

  subscribe(topic: string, handler: (topic: string, payload: Buffer) => void): void {
    const client = this.requireClient();
    client.subscribe(topic, { qos: 1 }, (error) => { if (error) client.emit('error', error); });
    const listener = (receivedTopic: string, payload: Buffer) => {
      if (mqttTopicMatches(topic, receivedTopic)) handler(receivedTopic, payload);
    };
    this.listeners.push(listener);
    client.on('message', listener);
  }

  publish(topic: string, value: unknown, options: mqtt.IClientPublishOptions = {}): Promise<void> {
    const payload = Buffer.isBuffer(value) ? value : typeof value === 'string' ? value : JSON.stringify(value);
    return new Promise((resolve, reject) => this.requireClient().publish(topic, payload, options, (error) => error ? reject(error) : resolve()));
  }

  topic(...parts: string[]): string {
    return [this.config.topicPrefix ?? 'office', ...parts].filter(Boolean).join('/');
  }

  async close(): Promise<void> {
    if (!this.client) return;
    const client = this.client;
    this.client = undefined;
    for (const listener of this.listeners.splice(0)) client.removeListener('message', listener);
    if (!this.ownsClient) return; // shared connection belongs to the host application
    await new Promise<void>((resolve) => client.end(false, {}, () => resolve()));
  }

  private requireClient(): mqtt.MqttClient {
    if (!this.client) throw new Error('MQTT client is not connected; call connect() first');
    return this.client;
  }
}

function mqttTopicMatches(filter: string, topic: string): boolean {
  const f = filter.split('/'); const t = topic.split('/');
  for (let i = 0; i < f.length; i++) {
    if (f[i] === '#') return true;
    if (i >= t.length || (f[i] !== '+' && f[i] !== t[i])) return false;
  }
  return f.length === t.length;
}
