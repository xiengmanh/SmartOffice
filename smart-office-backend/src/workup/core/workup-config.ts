export interface WorkupConfig {
  mqttUrl: string;
  clientId?: string;
  username?: string;
  password?: string;
  reconnectPeriodMs?: number;
  connectTimeoutMs?: number;
  topicPrefix?: string;
}

export function loadWorkupConfig(env: NodeJS.ProcessEnv = process.env): WorkupConfig {
  return {
    mqttUrl: env.WORKUP_MQTT_URL ?? 'mqtt://localhost:1883',
    clientId: env.WORKUP_MQTT_CLIENT_ID,
    username: env.WORKUP_MQTT_USERNAME,
    password: env.WORKUP_MQTT_PASSWORD,
    reconnectPeriodMs: numberFromEnv(env.WORKUP_MQTT_RECONNECT_MS, 1000),
    connectTimeoutMs: numberFromEnv(env.WORKUP_MQTT_CONNECT_TIMEOUT_MS, 30_000),
    topicPrefix: (env.WORKUP_TOPIC_PREFIX ?? 'office').replace(/^\/+|\/+$/g, ''),
  };
}

function numberFromEnv(value: string | undefined, fallback: number): number {
  if (value === undefined) return fallback;
  const parsed = Number(value);
  if (!Number.isFinite(parsed) || parsed < 0) throw new Error('MQTT timing configuration must be a non-negative number');
  return parsed;
}
