'use client';

import type { ReactNode } from 'react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  AlertTriangle,
  Battery,
  CheckCircle2,
  Droplets,
  Radio,
  Snowflake,
  Thermometer,
  WifiOff,
  Zap,
} from 'lucide-react';
import { useIoTDashboard } from '@/hooks/useIoTDashboard';
import {
  useIoTDeviceStatus,
  type IoTConnectionState,
} from '@/hooks/useIoTDeviceStatus';
import type { IoTDeviceStatus } from '@/services/iotDeviceService';

const SERIES_TEMP = '#2a78d6';
const SERIES_HUMIDITY = '#eb6834';
const SERIES_SHOCK = '#e34948';

function formatTime(timestamp: string): string {
  return new Date(timestamp).toLocaleTimeString([], {
    hour: '2-digit',
    minute: '2-digit',
  });
}

const STATUS_BADGES: Record<
  IoTDeviceStatus,
  { label: string; className: string; Icon: typeof CheckCircle2 }
> = {
  online: {
    label: 'Online',
    className:
      'border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-900/30 dark:text-emerald-300',
    Icon: CheckCircle2,
  },
  degraded: {
    label: 'Degraded',
    className:
      'border-amber-300 bg-amber-50 text-amber-900 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200',
    Icon: AlertTriangle,
  },
  offline: {
    label: 'Offline',
    className:
      'border-red-200 bg-red-50 text-red-800 dark:border-red-800 dark:bg-red-900/30 dark:text-red-300',
    Icon: WifiOff,
  },
};

const CONNECTION_LABELS: Record<IoTConnectionState, string> = {
  live: 'Live updates connected',
  connecting: 'Connecting to live updates...',
  unavailable: 'Live updates unavailable. Showing the last loaded status.',
};

/** Health badge: icon and text label so status never relies on color alone. */
function DeviceStatusBadge({ status }: { status: IoTDeviceStatus }) {
  const { label, className, Icon } = STATUS_BADGES[status];
  return (
    <span
      data-status={status}
      className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${className}`}
    >
      <Icon className="h-3.5 w-3.5" aria-hidden="true" />
      {label}
    </span>
  );
}

function DeviceHealthPanel() {
  const { devices, isLoading, isError, error, connectionState } =
    useIoTDeviceStatus();

  return (
    <section
      aria-label="Device health"
      className="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800"
    >
      <div className="mb-3 flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between">
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">
          Device Health
        </h2>
        <p
          className="text-xs text-gray-500 dark:text-gray-400"
          data-connection={connectionState}
        >
          {CONNECTION_LABELS[connectionState]}
        </p>
      </div>

      {isLoading ? (
        <div
          role="status"
          aria-label="Loading devices"
          className="animate-pulse space-y-2"
        >
          {[0, 1, 2].map((i) => (
            <div key={i} className="h-10 rounded bg-gray-200 dark:bg-gray-700" />
          ))}
        </div>
      ) : isError ? (
        <p
          role="alert"
          className="rounded-lg border border-red-200 bg-red-50 p-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
        >
          Failed to load IoT devices{error ? `: ${error.message}` : '.'}
        </p>
      ) : devices.length === 0 ? (
        <p className="text-sm text-gray-600 dark:text-gray-300">
          No IoT devices are connected yet.
        </p>
      ) : (
        <ul
          aria-live="polite"
          className="grid grid-cols-1 gap-2 sm:grid-cols-2 lg:grid-cols-3"
        >
          {devices.map((device) => (
            <li
              key={device.id}
              data-testid={`iot-device-${device.id}`}
              className="flex items-center justify-between gap-3 rounded-lg border border-gray-200 px-3 py-2 dark:border-gray-700"
            >
              <span className="min-w-0 truncate text-sm font-medium text-gray-900 dark:text-white">
                {device.name}
              </span>
              <DeviceStatusBadge status={device.status} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

function LiveStreamBanner() {
  return (
    <header className="flex flex-col gap-2 rounded-lg border border-gray-200 bg-gray-900 p-4 text-white dark:border-gray-700 sm:flex-row sm:items-center sm:justify-between">
      <div>
        <h1 className="text-xl font-semibold tracking-tight">Live Fleet Stream</h1>
        <p className="text-sm text-gray-300">
          Real-time IoT telemetry from connected shipment sensors.
        </p>
      </div>
      <div
        className="flex w-fit items-center gap-2 rounded-full bg-white/10 px-3 py-1"
        role="status"
        aria-live="polite"
      >
        <span className="relative flex h-2.5 w-2.5">
          <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-red-400 opacity-75" />
          <span className="relative inline-flex h-2.5 w-2.5 rounded-full bg-red-500" />
        </span>
        <span className="text-xs font-semibold uppercase tracking-wide">Live</span>
      </div>
    </header>
  );
}

interface HighlightCardProps {
  icon: ReactNode;
  title: string;
  primaryLabel: string;
  primaryValue: string;
  secondaryLabel: string;
  secondaryValue: string;
}

function HighlightCard({
  icon,
  title,
  primaryLabel,
  primaryValue,
  secondaryLabel,
  secondaryValue,
}: HighlightCardProps) {
  return (
    <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="mb-3 flex items-center gap-2">
        {icon}
        <h2 className="text-sm font-semibold text-gray-900 dark:text-white">{title}</h2>
      </div>
      <div className="flex items-end justify-between gap-4">
        <div>
          <p className="text-xs text-gray-500 dark:text-gray-400">{primaryLabel}</p>
          <p className="text-2xl font-bold text-gray-900 dark:text-white">{primaryValue}</p>
        </div>
        <div className="text-right">
          <p className="text-xs text-gray-500 dark:text-gray-400">{secondaryLabel}</p>
          <p className="text-lg font-semibold text-gray-700 dark:text-gray-200">
            {secondaryValue}
          </p>
        </div>
      </div>
    </div>
  );
}

interface MetricCardProps {
  icon: ReactNode;
  label: string;
  value: string;
}

function MetricCard({ icon, label, value }: MetricCardProps) {
  return (
    <div className="flex items-center gap-3 rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-blue-50 text-blue-600 dark:bg-blue-900/30 dark:text-blue-400">
        {icon}
      </div>
      <div>
        <p className="text-xs text-gray-500 dark:text-gray-400">{label}</p>
        <p className="text-base font-semibold text-gray-900 dark:text-white">{value}</p>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div className="animate-pulse space-y-6" role="status" aria-label="Loading IoT dashboard">
      <div className="h-20 rounded-lg bg-gray-200 dark:bg-gray-700" />
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="h-28 rounded-lg bg-gray-200 dark:bg-gray-700" />
        <div className="h-28 rounded-lg bg-gray-200 dark:bg-gray-700" />
      </div>
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[0, 1, 2, 3].map((i) => (
          <div key={i} className="h-20 rounded-lg bg-gray-200 dark:bg-gray-700" />
        ))}
      </div>
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="h-72 rounded-lg bg-gray-200 dark:bg-gray-700" />
        <div className="h-72 rounded-lg bg-gray-200 dark:bg-gray-700" />
      </div>
    </div>
  );
}

export function IoTDashboard() {
  const { data, isLoading, isError, error } = useIoTDashboard();

  if (isLoading) {
    return <DashboardSkeleton />;
  }

  if (isError) {
    return (
      <div
        role="alert"
        className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-300"
      >
        Failed to load IoT dashboard data{error ? `: ${error.message}` : '.'}
      </div>
    );
  }

  if (!data) {
    return null;
  }

  const { coldChain, shockMonitoring, telemetry, summary } = data;

  const latestTemp = telemetry.length
    ? telemetry[telemetry.length - 1].temperatureC
    : coldChain.currentTempC;
  const firstTemp = telemetry.length ? telemetry[0].temperatureC : latestTemp;
  const tempTrend = latestTemp >= firstTemp ? 'rising' : 'falling';

  const shockTrendSummary = shockMonitoring.events.length
    ? `${shockMonitoring.events.length} impact events recorded, peak force ${Math.max(
        ...shockMonitoring.events.map((event) => event.forceG),
      ).toFixed(2)}g.`
    : 'No impact events recorded in this window.';

  return (
    <div className="space-y-6">
      <LiveStreamBanner />

      <DeviceHealthPanel />

      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2" aria-label="Sensor highlights">
        <HighlightCard
          icon={<Snowflake className="h-4 w-4 text-blue-500" aria-hidden="true" />}
          title="Cold Chain Integrity"
          primaryLabel="Current Temperature"
          primaryValue={`${coldChain.currentTempC.toFixed(1)}°C`}
          secondaryLabel="Compliance"
          secondaryValue={`${coldChain.complianceRate.toFixed(1)}%`}
        />
        <HighlightCard
          icon={<Zap className="h-4 w-4 text-amber-500" aria-hidden="true" />}
          title="Shock Monitoring"
          primaryLabel="Current G-Force"
          primaryValue={`${shockMonitoring.currentForceG.toFixed(2)}g`}
          secondaryLabel="Impact Events"
          secondaryValue={`${shockMonitoring.events.length}`}
        />
      </section>

      <section
        className="grid grid-cols-2 gap-4 lg:grid-cols-4"
        aria-label="Live telemetry metrics"
      >
        <MetricCard
          icon={<Thermometer className="h-4 w-4" aria-hidden="true" />}
          label="Temperature"
          value={`${summary.temperatureC.toFixed(1)}°C`}
        />
        <MetricCard
          icon={<Droplets className="h-4 w-4" aria-hidden="true" />}
          label="Humidity"
          value={`${summary.humidityPct.toFixed(0)}%`}
        />
        <MetricCard
          icon={<Radio className="h-4 w-4" aria-hidden="true" />}
          label="GPS Signal"
          value={`${summary.gpsSignalPct.toFixed(0)}%`}
        />
        <MetricCard
          icon={<Battery className="h-4 w-4" aria-hidden="true" />}
          label="Battery Level"
          value={`${summary.batteryPct.toFixed(0)}%`}
        />
      </section>

      <section className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">
            Temperature &amp; Humidity Over Time
          </h2>
          <p className="sr-only">
            {`Temperature is currently ${tempTrend} and reads ${latestTemp.toFixed(
              1,
            )}°C. Humidity is at ${summary.humidityPct.toFixed(0)} percent.`}
          </p>
          <div
            className="h-64 w-full"
            role="img"
            aria-label={`Line chart of temperature and humidity readings over time, temperature is ${tempTrend}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={telemetry}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e1e0d9" />
                <XAxis
                  dataKey="timestamp"
                  tickFormatter={formatTime}
                  stroke="#898781"
                  fontSize={12}
                />
                <YAxis stroke="#898781" fontSize={12} />
                <Tooltip labelFormatter={(value) => formatTime(String(value))} />
                <Legend />
                <Area
                  type="monotone"
                  dataKey="temperatureC"
                  name="Temperature (°C)"
                  stroke={SERIES_TEMP}
                  fill={SERIES_TEMP}
                  fillOpacity={0.15}
                  strokeWidth={2}
                />
                <Line
                  type="monotone"
                  dataKey="humidityPct"
                  name="Humidity (%)"
                  stroke={SERIES_HUMIDITY}
                  strokeWidth={2}
                  dot={false}
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-lg border border-gray-200 bg-white p-4 dark:border-gray-700 dark:bg-gray-800">
          <h2 className="mb-1 text-sm font-semibold text-gray-900 dark:text-white">
            Shock Events (G-Force)
          </h2>
          <p className="sr-only">{shockTrendSummary}</p>
          <div
            className="h-64 w-full"
            role="img"
            aria-label={`Bar chart of shock events by G-force. ${shockTrendSummary}`}
          >
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={shockMonitoring.events}>
                <CartesianGrid strokeDasharray="3 3" stroke="#e1e0d9" />
                <XAxis
                  dataKey="timestamp"
                  tickFormatter={formatTime}
                  stroke="#898781"
                  fontSize={12}
                />
                <YAxis stroke="#898781" fontSize={12} />
                <Tooltip labelFormatter={(value) => formatTime(String(value))} />
                <Bar dataKey="forceG" name="Force (g)" fill={SERIES_SHOCK} radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      </section>
    </div>
  );
}
