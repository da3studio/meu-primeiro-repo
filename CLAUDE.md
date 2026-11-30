# Blocos e Câmera

Ferramenta em um único arquivo (`index.html`) para montar uma maquete de blocos
3D, animar a câmera e exportar um vídeo-guia de movimento. O vídeo-guia é
enviado a uma IA de vídeo, que mantém o movimento e troca os blocos por imagem
realista. O usuário trabalha com visualização de arquitetura e fala português.

## Do pedido ao vídeo: o fluxo automático

Quando o usuário descrever um vídeo, enviar um render ou pedir "gere o vídeo
de blocos", siga estes passos sem pedir confirmação a cada um.

1. **Escreva a cena** em `cenas/<nome-curto>.json`, no formato abaixo, com os
   objetos e o movimento completo de câmera em `keys`.
2. **Renderize**: `npm install` (só na primeira vez da sessão) e depois
   `node scripts/render.cjs cenas/<nome>.json`. A saída vai para `saida/`:
   o MP4, o PNG do primeiro quadro e a folha de contato `_quadros.jpg`.
3. **Confira**: abra a folha de contato com a ferramenta de leitura de imagem
   e veja se o enquadramento e o movimento batem com o pedido. Se o script
   avisar que a câmera atravessa objetos, corrija os keyframes e renderize de
   novo. Não entregue sem olhar a folha de contato.
4. **Entregue** ao usuário o MP4 e o PNG do primeiro quadro, e o prompt visual
   do passo seguinte.
5. **IA de vídeo**: veja a seção "Vídeo final".

`saida/` não vai para o git. As cenas em `cenas/` vão.

## Formato da cena

```json
{
  "aspect": "9:16",
  "duration": 8,
  "fps": 24,
  "ease": "smooth",
  "objects": [
    {"type": "box", "name": "Térreo", "pos": [0, 0, 0], "size": [12, 3, 8], "rotY": 0, "color": "#4a4a4d"}
  ],
  "keys": [
    {"t": 0, "pos": [-12, 1.6, 22], "target": [0, 3, 0], "focal": 24, "roll": 0},
    {"t": 8, "pos": [3, 1.7, 11], "target": [1, 2.6, 0], "focal": 28, "roll": 0}
  ]
}
```

- Metros, Y para cima, chão em y = 0. Volume principal na origem, com a
  fachada principal virada para +Z (a câmera fica em z positivo).
- `pos` é o centro da **base** do objeto. `size` é largura (X), altura (Y),
  profundidade (Z). `rotY` em graus. Para peças inclinadas (cabos, varais,
  lonas), use `"rot": [x, y, z]` no lugar: um bloco comprido em X com
  `[0, giro, inclinação]` gira no plano e sobe ou desce ao longo do comprimento.
- Tipos: `box`, `cylinder`, `sphere`, `ramp` (lado alto em +X), `roof`
  (cumeeira ao longo de Z), `tree` (size = [altura × 3]), `person`
  ([1.7, 1.7, 1.7]) e `car` (comprimento em X, [4.4, 4.4, 4.4]).
- `aspect`: `9:16`, `16:9`, `1:1`, `4:5` ou `4:3`. `ease`: `smooth`, `linear`,
  `out` ou `in`. `path`: `curve` (padrão) ou `line`. `res`: 720 ou 1080.
- `keys`: instante `t` em segundos, `pos` da câmera, `target` para onde ela
  olha, `focal` em mm (12 a 120) e `roll` em graus (-45 a 45). A câmera passa
  por todos em curva suave. No lugar de `keys`, `"camera": {pos, target, focal}`
  define só o ponto de vista inicial.

`cenas/exemplo-casa-piscina.json` é um exemplo completo que renderiza sem avisos.

## Como modelar bem

- Estime medidas reais: pé-direito de 3 m, porta de 0,9 × 2,1 m, portão de
  garagem de 2,5 × 2,2 m, carro de 4,4 m.
- Volumes grandes primeiro, depois balanços, coberturas e muros.
- Portas, janelas e painéis são blocos finos (0,12 m), 3 cm para fora da
  fachada, na cor do material: vidro `#8fb6c9`, madeira `#c9812f`, concreto
  `#b9b9b4`, grafite `#4a4a4d`, branco `#f2f0ea`.
- Pisos são blocos baixos com alturas levemente diferentes (0,04 / 0,05 /
  0,08) para não coincidirem: grama `#b4c796`, asfalto `#5b5d61`, calçada
  `#c9c7c0`, água `#5fb3c9`.
- Entre 15 e 60 objetos. Nomes curtos em português.

## Como dirigir a câmera

- Altura dos olhos: 1,6 m. Drone ou grua: de 6 a 15 m.
- De 2 a 5 keyframes bastam. Um movimento só por vídeo lê melhor do que vários
  encadeados.
- Mantenha `target` no assunto (fachada, porta, piscina) e mexa em `pos`.
- Deixe pelo menos 1 m de folga entre a câmera e qualquer volume, inclusive
  copas de árvore.
- Lentes: 16 a 24 mm para fachadas e interiores, 35 a 50 mm para detalhes.
- Duração de 5 a 10 s, que é o que as IAs de vídeo aceitam bem.

## Vídeo final

O vídeo de blocos é a referência de movimento. A IA de vídeo recebe o MP4 e um
prompt que descreve **só o visual**, nunca o movimento. Modelo de prompt:

```
Transform this block mockup into a photorealistic architectural video.
Keep the exact camera movement, framing and geometry of the source.
<materiais, vegetação, céu, luz e clima da cena>
Natural colors, realistic materials, cinematic motion blur.
```

- **Magnific**: quando o conector estiver disponível, envie o MP4 com
  `creations_request_upload` + `creations_finalize_upload` e edite com
  `video_modify`. Antes, confira o saldo (`account_balance`) e o custo
  (`simulate_cost`), e diga o custo ao usuário.
- **Higgsfield**: o conector desta conta gera vídeo, mas pode não ter a função
  de enviar arquivos. Se `media_upload` não estiver na lista de ferramentas,
  entregue o MP4 e o prompt e peça ao usuário para subir o vídeo no site.
- Gerar vídeo gasta créditos. Só gere com pedido explícito do usuário.

## Código

- `index.html` roda sozinho no navegador e também é a fonte da versão
  publicada como artefato no Claude (o trecho entre `<!--APP-->` e
  `<!--/APP-->`). As bibliotecas vêm do jsDelivr por `importmap`.
- `window.blocosCamera` é a API usada pela automação: `load(cena)`, `check()`,
  `frame(t)` e `video()`.
- `scripts/render.cjs` usa o Playwright já instalado no ambiente e serve
  three.js e mp4-muxer de `node_modules`, porque o CDN pode estar bloqueado.
- Ao mudar o `index.html`, renderize `cenas/exemplo-casa-piscina.json` para
  confirmar que a exportação continua funcionando.
