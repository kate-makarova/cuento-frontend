// Tags not allowed in character profile fields and signatures.
// Must match ProfileForbiddenBBTags in the backend (Services/bbcode_validator.go), which enforces it.
export const PROFILE_FORBIDDEN_BB_TAGS: readonly string[] = ['video', 'audio', 'code', 'spoiler', 'npc', 'hide', '*', 'insert-post'];
