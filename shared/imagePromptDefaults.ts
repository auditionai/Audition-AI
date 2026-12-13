export const DEFAULT_IMAGE_NEGATIVE_PROMPT = 'crowd, extra people, audience, bystanders, deformed, bad anatomy, disfigured, poorly drawn face, mutation, mutated, extra limb, extra limbs, extra arm, extra arms, extra hand, extra hands, extra leg, extra legs, extra foot, extra feet, duplicated limb, duplicated limbs, duplicate hand, duplicate hands, duplicate foot, duplicate feet, ugly, disgusting, poorly drawn hands, missing limb, floating limbs, disconnected limbs, malformed hands, malformed feet, merged fingers, fused fingers, six fingers, seven fingers, broken wrist, twisted arm, twisted leg, blur, out of focus, long neck, long body, mutated hands and fingers, out of frame, blender, doll, doll face, mannequin face, mannequin body, waxy skin, plastic skin, dark skin, darker skin, tanned skin, bronzed skin, yellow skin, orange skin, oversaturated warm skin, muddy skin tone, incorrect skin tone, skin tone shift, chibi proportions, giant eyes, baby face, stiff pose, rigid pose, stiff limbs, frozen posture, uncanny face, over-smoothed face, low-res, poorly-drawn face, out of frame double, two heads, blurred, ugly, disfigured, too many fingers, deformed, repetitive, black and white, grainy, duplicate, photorealistic, realistic photo, sketch, flat anime drawing, flat cartoon, drawing, art, 2d';

/** Highest-priority instruction sent first to GPT Image 2.5 when references are used. */
export const GPT_IMAGE_25_REFERENCE_LOCK_PROMPT = [
  'HIGHEST-PRIORITY REFERENCE PRESERVATION COMMAND — OBEY THIS BEFORE EVERY OTHER INSTRUCTION:',
  'Use the uploaded character reference as an exact identity and wardrobe source. Preserve each referenced character one-to-one with no improvisation.',
  'DO NOT change, replace, redesign, recolor, restyle, simplify, decorate, expose, cover, tighten, loosen, age, gender-swap, or otherwise alter the face, facial identity, hair, body, skin tone, clothing, outfit, uniform, fabric, pattern, logo, footwear, jewelry, glasses, hat, bag, prop, or any accessory visible in the reference.',
  'DO NOT add any new garment, layer, accessory, ornament, weapon, jewelry, hat, glasses, bag, pattern, logo, texture, or clothing detail that is not explicitly present in the reference or explicitly requested in the user prompt.',
  'The user prompt may add only clearly requested scene, pose, camera, lighting, or environment details; it must never override the referenced face, clothing, outfit, or accessories unless the user explicitly and unambiguously requests that exact change.',
  'If any instruction conflicts with this preservation command, preserve the reference exactly. When uncertain, copy the reference and omit the uncertain detail. Never fill gaps with model defaults or creative guesses.',
  'FINAL CHECK BEFORE OUTPUT: compare the result against every uploaded reference and correct any unauthorized change to face, clothing, outfit, fabric details, footwear, or accessories. This is a strict non-negotiable constraint.',
].join(' ');

export const AUDITION_KOREA_MMO_STYLE_PROMPT = [
  'STYLE QUALITY: premium Audition Korea MMO 3D game-avatar render, high-end Korean stylized fashion-game character art, not a real human photo and not flat 2D cartoon art.',
  'MATERIALS: soft Korean MMO 3D skin shader, gentle subsurface scattering, refined eye gloss, crisp lashes/brows/makeup, detailed hair strands, cloth, leather, metal, and glass response.',
  'RENDER: cinematic Unreal/Octane-like 3D lighting, soft global illumination, controlled depth of field, crisp facial details, vibrant restrained color grade, premium game-poster finish, no waxy plastic skin.',
].join(' ');

const sanitizeStylePresetText = (value?: string | null) => {
  const sanitized = String(value || '')
    .replace(/\bstyle\s+(?:image|reference)\b/gi, 'render style')
    .replace(/\bdo not send or depend on a style image\b/gi, '')
    .replace(/\buploaded style image\b/gi, 'style direction')
    .replace(/\s+/g, ' ')
    .trim();

  return sanitized.length > 220 ? `${sanitized.slice(0, 220).trim()}...` : sanitized;
};

export const buildAuditionKoreaMmoStylePrompt = (stylePresetText?: string | null) =>
  [AUDITION_KOREA_MMO_STYLE_PROMPT, sanitizeStylePresetText(stylePresetText)]
    .filter(Boolean)
    .join(' ');

/** High-priority 3D game-avatar lock prepended to Video Generation prompts when reference images are used. */
export const AUDITION_VIDEO_CHARACTER_LOCK_PROMPT = [
  'STRICT 3D GAME CHARACTER IDENTITY & STYLE LOCK:',
  'Preserve the exact Audition Korea MMO 3D stylized game-avatar character from the reference image across every single frame.',
  'Keep the exact face structure, eyes, makeup, hair, stylized 3D game body proportions, outfit, footwear, and every accessory unchanged.',
  'DO NOT convert the character into a real human, photorealistic person, live-action actor, or 2D anime/cartoon; maintain the original stylized 3D game-avatar shader, smooth 3D skin, and proportions throughout all camera moves and expressions.',
].join(' ');

/** High-priority 3D game-avatar lock prepended to Motion Control prompts so motion transfers without humanizing the avatar. */
export const AUDITION_MOTION_CHARACTER_LOCK_PROMPT = [
  'STRICT 3D GAME CHARACTER REPLACEMENT & STYLE LOCK:',
  'Replace the subject using the exact Audition Korea MMO 3D stylized game-avatar character from the reference image, transferring ONLY the body motion, dance choreography, timing, and expressions from the reference video.',
  'Lock the exact face, eyes, hair, stylized 3D game proportions, outfit, footwear, and accessories across every frame.',
  'DO NOT humanize, photorealize, or turn the 3D game character into a real human or different person; preserve the original 3D game-avatar art style 100%.',
].join(' ');

export const buildAuditionVideoLockedPrompt = (
  userPrompt: string,
  options?: { mode?: 'video' | 'motion'; hasReferenceImage?: boolean; maxChars?: number },
): string => {
  const cleanUser = String(userPrompt || '').trim();
  const mode = options?.mode || 'video';
  const hasRef = options?.hasReferenceImage !== false;
  const prefix =
    mode === 'motion'
      ? AUDITION_MOTION_CHARACTER_LOCK_PROMPT
      : hasRef
        ? AUDITION_VIDEO_CHARACTER_LOCK_PROMPT
        : AUDITION_KOREA_MMO_STYLE_PROMPT;

  const combined = cleanUser ? `${prefix}\n\n${cleanUser}` : prefix;
  if (options?.maxChars && options.maxChars > 0 && combined.length > options.maxChars) {
    return combined.slice(0, options.maxChars).trim();
  }
  return combined;
};
