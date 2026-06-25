export interface Tool {
  id: number; name: string; description: string; schema_strict: boolean;
  parameters: Record<string, any>; kind: string;
}
export interface Agent {
  id: number; name: string; instructions: string; model_provider: string;
  model_name: string; temperature: number; max_tokens: number; effort: string;
  image_gen_enabled: boolean; web_search_enabled: boolean;
  code_enabled: boolean; premium_search_enabled: boolean;
  rag_id: number | null;
  linked_agent_ids: number[]; tools: Tool[];
}
export interface Rag { id: number; name: string; backend: string; embedding_model: string | null; }
export interface Skill { id: number; name: string; description: string; parameters: Record<string, any>; natural_language_source: string; }
export interface Connector { id: number; name: string; url: string; transport: string; }
export interface RunResult { answer: string; trace: any[]; images: string[]; }
export interface Providers { providers: Record<string, Record<string, boolean>>; default_models: Record<string, string>; }

// Analisi Documento
export interface DocBox {
  page: number; type: string; label: string; content: string;
  x: number; y: number; w: number; h: number; confidence: number | null;
}
export interface AnalyzeResult {
  answer: string; trace: any[]; images: string[];
  boxes: DocBox[]; extracted_images: string[]; pages_analyzed: number[];
}
export interface DocUploadOut { file_id: string; filename: string; page_count: number; file_size: number; }
