# Brinquedos Esquecidos 0.4 - como colocar online

Arquivos (todos juntos, na raiz do repositório): index.html, server.js, package.json

## 1. GitHub
1. Crie uma conta em github.com e um repositório novo (ex.: brinquedos-esquecidos).
2. Use "Add file > Upload files", envie os 3 arquivos com esses nomes exatos e confirme (Commit).

## 2. Render
1. Entre em render.com com a conta do GitHub.
2. New > Web Service e escolha o repositório.
3. Language: Node | Build Command: npm install | Start Command: npm start | Instance Type: Free
4. Crie o serviço e espere aparecer "Live". O endereço será parecido com https://brinquedos-esquecidos.onrender.com

## 3. Teste com dois aparelhos
Use, se possível, um no Wi-Fi e outro nos dados móveis.
1. Os dois abrem o endereço do Render.
2. Aparelho 1: MULTIPLAYER > apelido > CRIAR SALA.
3. Aparelho 2: MULTIPLAYER > apelido > código > ENTRAR NA SALA.
4. Os dois nomes aparecem na lista. O dono toca em INICIAR PARTIDA.
5. Confira: um vê o outro andar; o monstro está no mesmo lugar; quem cai pode ser salvo (chegue perto e toque em USAR).

## Testar no computador (opcional, precisa do Node 20+)
    npm install
    npm start
Abra http://localhost:3000. Outro aparelho no mesmo Wi-Fi abre http://IP-DO-COMPUTADOR:3000

## Para atualizar o jogo
Envie o novo index.html ao GitHub. O Render publica de novo sozinho.
