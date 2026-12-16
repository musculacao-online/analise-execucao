// Configuração do funil. A chave "anon" do Supabase é pública por natureza:
// as tabelas só aceitam INSERT (ver supabase/schema.sql), ninguém consegue ler os leads com ela.
window.MO_CONFIG = {
  supabaseUrl: '',      // ex.: https://xxxxxxxx.supabase.co
  supabaseAnonKey: '',  // Project Settings > API > anon public
  whatsapp: '5513991423404'
};
