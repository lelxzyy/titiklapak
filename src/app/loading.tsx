export default function Loading() {
  return (
    <div className="min-h-[60vh] max-w-7xl mx-auto px-4 sm:px-6 py-10 space-y-6 animate-pulse">
      <div className="h-2.5 w-36 rounded-full bg-line/70" />
      <div className="h-10 w-2/3 max-w-md rounded-2xl bg-line/60" />
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4 pt-2">
        <div className="h-44 rounded-3xl border-2 border-line bg-card/70" />
        <div className="h-44 rounded-3xl border-2 border-line bg-card/70" />
        <div className="hidden lg:block h-44 rounded-3xl border-2 border-line bg-card/70" />
      </div>
    </div>
  );
}
