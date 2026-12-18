// Configuração do funil. A chave "anon" do Supabase é pública por natureza:
// as tabelas só aceitam INSERT (ver supabase/schema.sql), ninguém consegue ler os leads com ela.
window.MO_CONFIG = {
  supabaseUrl: '',      // ex.: https://xxxxxxxx.supabase.co
  supabaseAnonKey: 'sb_publishable_24O8jE8eLAzuTxs2zZo8hQ_jCgajRef',  // chave pública (publishable)
  whatsapp: '5513991423404'
};
