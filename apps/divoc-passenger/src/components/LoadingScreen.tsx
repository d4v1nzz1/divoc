export default function LoadingScreen() {
  return (
    <div className="cockpit-bg min-h-dvh px-5 py-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8 flex items-center justify-between">
          <div className="h-7 w-24 animate-pulse rounded-lg bg-white/10" />
          <div className="h-7 w-32 animate-pulse rounded-full bg-white/5" />
        </div>
        <div className="grid gap-4 lg:grid-cols-12 lg:gap-5">
          <div className="space-y-4 lg:col-span-5">
            <div className="glass-card h-72 animate-pulse rounded-3xl" />
            <div className="glass-card h-52 animate-pulse rounded-3xl" />
          </div>
          <div className="space-y-4 lg:col-span-7">
            <div className="glass-card h-[32rem] animate-pulse rounded-3xl" />
            <div className="glass-card h-56 animate-pulse rounded-3xl" />
          </div>
        </div>
      </div>
    </div>
  )
}
