/** Shows which compute backend is active (WebGPU = graphics card, WASM = CPU). */
export default function BackendBadge({ device, dtype, reason }) {
  if (!device) return null;
  return (
    <span className={`badge ${device === 'webgpu' ? 'badge-gpu' : 'badge-wasm'}`} title={reason || undefined}>
      {device === 'webgpu' ? 'WebGPU (graphics card)' : 'WASM (CPU)'}
      {dtype ? <span className="badge-sub"> · {dtype}</span> : null}
    </span>
  );
}
