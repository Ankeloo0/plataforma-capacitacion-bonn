export const PROVEEDORES_LLM = { GROQ: 'GROQ', OPENAI: 'OPENAI', OLLAMA: 'OLLAMA' } as const;

export type ProveedorLlm = (typeof PROVEEDORES_LLM)[keyof typeof PROVEEDORES_LLM];

//los tres hablan el formato de openai: solo cambian la direccion, la clave y como se llama el limite de la respuesta
export const DATOS_PROVEEDOR: Record<
  ProveedorLlm,
  { url: string; usaClave: boolean; campoLimite: 'max_tokens' | 'max_completion_tokens' }
> = {
  GROQ: { url: 'https://api.groq.com/openai/v1', usaClave: true, campoLimite: 'max_completion_tokens' },
  OPENAI: { url: 'https://api.openai.com/v1', usaClave: true, campoLimite: 'max_completion_tokens' },
  OLLAMA: { url: 'http://localhost:11434/v1', usaClave: false, campoLimite: 'max_tokens' },
};
