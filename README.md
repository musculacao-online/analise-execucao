# Análise de execução por vídeo (funil MO)

Página estática. A análise roda no celular do visitante (MediaPipe Pose, modelo "full"),
então não há servidor processando vídeo. Os leads vão para um projeto Supabase separado.

## Arquivos
- `index.html` + `app.js`: as 4 telas (entrada, envio, captura, resultado) e o analisador.
- `config.js`: URL e chave anon do Supabase, número do WhatsApp.
- `mp/`: arquivos do modelo de pose (cerca de 22 MB, ficam em cache no navegador).
- `supabase/schema.sql`: tabelas `leads` e `analises`, só com permissão de inserir para o site, e a visão `leads_com_nota` para a equipe.
- `vercel.json`: cache longo dos arquivos do modelo e `noindex`.

## Colocar no ar
1. Supabase: criar o projeto, rodar `supabase/schema.sql` no SQL Editor, copiar URL e chave anon para `config.js`.
2. Vercel: New Project > importar este repositório > Framework "Other" > Deploy (sem build).
3. Domínio: em Vercel > Settings > Domains, adicionar `analise.musculacaoonline.com.br` e criar o CNAME que a Vercel indicar no DNS.

## Ver os leads
Supabase > Table Editor > `leads_com_nota` (nome, WhatsApp, exercício, nota, erro principal, origem UTM).

## Origem do lead
Links com `?utm_source=story&utm_campaign=...` ficam gravados no lead. Sem Pixel, de propósito.
