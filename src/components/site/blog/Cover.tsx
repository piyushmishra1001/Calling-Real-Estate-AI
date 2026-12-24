/** A light branded cover for blog cards: the CallWale mark and wordmark on a soft tint. No image download needed. */
export function Cover() {
  return (
    <div className="post-cover" aria-hidden="true">
      <svg viewBox="0 0 64 64" width="44" height="44"><rect width="64" height="64" rx="18" fill="#0F5C45" /><path d="M16 32v-6m10 14V22m10 28V12m10 26V26" stroke="#F2A516" strokeWidth="5.5" strokeLinecap="round" fill="none" /></svg>
      <span className="post-cover-word">CallWale<b>AI</b></span>
    </div>
  );
}
