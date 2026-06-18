export default function LoadingScreen() {
  return (
    <div className="min-h-dvh flex flex-col items-center justify-center gap-4 bg-divoc-navy">
      <div className="font-serif text-2xl text-white tracking-wide">DIVOC</div>
      <div className="w-8 h-8 border-2 border-white/20 border-t-divoc-gold rounded-full animate-spin" />
    </div>
  )
}
