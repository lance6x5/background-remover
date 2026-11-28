/**
 * Loads a background-removal model with Transformers.js WITHOUT pipeline().
 *
 * Why: in Transformers.js 4.3, pipeline() first works out which files it needs
 * by fetching config.json and preprocessor_config.json from the "main" branch,
 * ignoring the `revision` option. Loading the config, processor and model
 * ourselves passes the pinned commit to every request, so the app only ever
 * downloads the exact files it was tested against.
 *
 * Inference mirrors Transformers.js' ImageSegmentationPipeline for
 * single-output matting models (ORMBG, MODNet, BiRefNet): feed pixel_values
 * under the session's input name, apply a sigmoid if the output looks like
 * logits, scale to 0..255 and resize to the input image.
 *
 * `T` is the Transformers.js module (injected so this file is testable).
 */
const EPSILON = 1e-5;

export function createModelLoader(T) {
  const candidates = [T.AutoModelForImageSegmentation, T.AutoModelForSemanticSegmentation, T.AutoModelForUniversalSegmentation].filter(Boolean);

  return async function loadSegmenter(_task, repo, { revision, device, dtype, progress_callback } = {}) {
    const hub = { revision, progress_callback };
    const config = await T.AutoConfig.from_pretrained(repo, hub);
    const cls = candidates.find((c) => c.supports?.(config.model_type));
    if (!cls) throw new Error(`Unsupported model type "${config.model_type}" for background removal.`);
    const [model, processor] = await Promise.all([
      cls.from_pretrained(repo, { ...hub, config, device, dtype }),
      T.AutoProcessor.from_pretrained(repo, hub),
    ]);

    const run = async (image) => {
      const session = model.sessions?.model;
      const inputNames = session?.inputNames || ['pixel_values'];
      const outputNames = session?.outputNames;
      const inputs = await processor(image);
      if (!inputNames.includes('pixel_values')) {
        if (inputNames.length !== 1) throw new Error(`Expected one model input, got ${inputNames.join(', ')}.`);
        inputs[inputNames[0]] = inputs.pixel_values;
      }
      const output = await model(inputs);
      const result = outputNames?.length ? output[outputNames[0]] : Object.values(output)[0];
      const item = result[0];
      if (item.data.some((x) => x < -EPSILON || x > 1 + EPSILON)) item.sigmoid_();
      const mask = await T.RawImage.fromTensor(item.mul_(255).to('uint8')).resize(image.width, image.height);
      return [{ label: null, score: null, mask }];
    };
    run.dispose = () => model.dispose?.();
    return run;
  };
}
