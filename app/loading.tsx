export default function Loading() {
  return (
    <div className="min-h-screen bg-[#f4f7fc]">
      <div className="fixed inset-x-0 top-0 z-50 h-1 overflow-hidden bg-purple-100">
        <div className="h-full w-1/2 animate-pulse rounded-r-full bg-gradient-to-r from-purple-700 via-fuchsia-500 to-emerald-500" />
      </div>
      <div className="mx-auto max-w-6xl space-y-5 p-6 pt-10">
        <div className="h-14 w-64 animate-pulse rounded-2xl bg-slate-200/80" />
        <div className="h-36 w-full animate-pulse rounded-3xl bg-slate-200/70" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          {[0, 1, 2, 3].map((i) => (
            <div
              key={i}
              className="h-24 animate-pulse rounded-2xl bg-white shadow-sm ring-1 ring-slate-200/60"
            />
          ))}
        </div>
      </div>
    </div>
  );
}
