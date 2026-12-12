/** Shows where the model runs, in plain words first (WebGPU = graphics card, WASM = processor). */
export default function BackendBadge({ device, dtype, reason }) {
  if (!device) return null;
  const gpu = device === 'webgpu';
  return (
    <span className={`badge ${gpu ? 'badge-gpu' : 'badge-wasm'}`} title={reason || undefined}>
      {gpu ? 'your graphics card' : 'your processor'}
      <span className="badge-sub">
        {' '}
        ({gpu ? 'WebGPU' : 'WASM'}
        {dtype ? ` · ${dtype}` : ''})
      </span>
    </span>
  );
}
