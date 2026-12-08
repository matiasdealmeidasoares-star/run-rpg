# RUN! — fichas online

## 1. Supabase
1. Crie um projeto em https://supabase.com.
2. Em SQL Editor > New query, cole `database.sql` e clique Run.
3. Em Project Settings > API, copie a Project URL e a chave publishable (ou anon).
4. Em Authentication > Settings, desative a confirmação de email. Esta versão usa username convertido internamente para `username@run.local`, sem email real. Recuperação de senha por email não funciona neste protótipo.

## 2. Configurar
1. Faça uma cópia de `config.example.js` chamada `config.js`.
2. Preencha URL e chave publishable/anon.
3. Nunca coloque `service_role`, senha do banco ou outra chave secreta no frontend.

## 3. Criar a conta do mestre
1. Abra o site e crie sua conta normalmente.
2. No Supabase SQL Editor, execute (troque SEU_USERNAME pelo seu username):
```sql
update auth.users
set raw_app_meta_data = coalesce(raw_app_meta_data, '{}'::jsonb) || '{"role":"master"}'::jsonb
where email = lower('SEU_USERNAME') || '@run.local';
```
3. Saia e entre novamente. O painel do mestre será liberado. Não dê acesso ao SQL Editor aos jogadores.

## 4. GitHub Pages
1. Crie um repositório `run-rpg`.
2. Envie `index.html`, `style.css`, `app.js`, `config.js` e `database.sql` para a raiz.
3. Abra Settings > Pages.
4. Em Build and deployment, escolha Deploy from a branch.
5. Selecione `main` e `/ (root)`, depois Save.
6. Aguarde o GitHub publicar o endereço.

## Segurança e limitações
- Cada ficha pertence ao ID da conta. RLS impede que jogadores leiam ou alterem fichas alheias.
- O mestre tem role guardada em `app_metadata`, que o próprio jogador não pode editar.
- O mestre pode abrir e editar as fichas dos jogadores.
- A chave publishable/anon é feita para uso no frontend; nunca exponha `service_role`.
- Teste com duas contas antes de distribuir o link.
