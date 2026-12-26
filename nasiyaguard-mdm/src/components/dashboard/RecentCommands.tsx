import { commandLabel, commandTone, timeAgo, type CommandLog, type Device } from "./model";

export function RecentCommands({ commands, devices }: { commands: CommandLog[]; devices: Device[] }) {
  return (
    <ul className="divide-y divide-line">
      {commands.slice(0, 10).map((c) => {
        const device = devices.find((d) => d.id === c.deviceId);
        return (
          <li key={c.id} className="flex flex-wrap items-center justify-between gap-2 px-4 py-3 sm:px-5">
            <div className="min-w-0">
              <span className={`text-xs font-semibold ${commandTone(c.command)}`}>{commandLabel(c.command)}</span>
              {device && <span className="ml-2 text-xs text-muted">{device.customerName} ({device.model})</span>}
            </div>
            <div className="text-right">
              <p className="text-xs text-ink">{c.issuedBy}</p>
              <time dateTime={c.createdAt} className="text-xs text-muted">{timeAgo(c.createdAt)}</time>
            </div>
          </li>
        );
      })}
    </ul>
  );
}
