# CONTEXTO GERAL DO PROJETO — SECTOR STUDIO 3D

> **Objetivo:** Documento central de arquitetura, decisões técnicas, regras de negócio, convenções de design e mapa modular do Sector Studio 3D.

---

## 1. Visão Geral do Projeto

O **Sector Studio** é um estúdio web 3D de alta precisão para planejamento, modelagem e exportação de layouts industriais, logísticos e de armazenagem (porta-paletes, trilhos de caixas, gavetas GG em gaiola metálica, áreas de demarcação em piso, paredes e estações de trabalho).

### Filosofia de Design e UX

- **Inspirado no Blender + Vercel Design System**:
  - Interface limpa, técnica, minimalista e silenciosa visualmente, com alta densidade informacional.
  - Paleta escura neutra (`#000000`, `#0a0a0a`, `#111115`, `#141416`, `#18181b`, `#1e1e21`).
  - Separação estrutural por bordas sutis (`border: 1px solid rgba(255,255,255,0.08)`).
  - Tipografia técnica compacta (`IBM Plex Sans` / `IBM Plex Mono`).
  - Zero decorações supérfluas ou efeitos chamativos.

### Stack Tecnológica

- **Framework:** Next.js 16 (App Router + React 19 + React Compiler)
- **3D Engine:** Three.js + React Three Fiber (`@react-three/fiber`) + Drei (`@react-three/drei`)
- **Estilização:** Tailwind CSS 4 + CSS Tokens em [globals.css](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/src/app/globals.css)
- **Ícones:** `@iconify/react` e `@carbon/icons-react`
- **Persistência / Exportação:** `localStorage` + pipeline `.glb` standalone via `GLTFExporter` / `GLTFLoader` e endpoint `/api/save-model`

---

## 2. Estrutura Modular de Pastas (`src/`)

```text
src/
├── app/                              # Next.js App Router (somente rotas, layout e API)
│   ├── api/save-model/route.js       # Grava arquivo .glb em public/models/
│   ├── globals.css
│   ├── layout.js
│   └── page.js                       # Server Component -> renderiza StudioEntrypoint
│
├── domain/                           # Lógica de domínio pura (sem React)
│   └── warehouse/
│       ├── addressCodes.js           # Regras de endereçamento (F/D) e códigos SKU
│       ├── crateCatalog.js           # Catálogo de caixas (Plástica, ULMA M/P, Gancho, Gaveta GG)
│       ├── crateLayouts.js           # Cálculo de posições das pilhas e trilhos
│       ├── deterministicColor.js     # Hash/seed e variação tonal exclusiva em Luminosidade (L)
│       ├── drawerShelfConfig.js      # Configuração e passos das colunas de Gaveta GG
│       ├── modelCapabilities.js      # Regras de resize, endereçamento, batching e trava de movimento
│       ├── palletMetrics.js          # Dimensões e extents do pallet PBR
│       └── rackLayout.js             # Cálculo paramétrico de Porta-Paletes (níveis/slots/vigas)
│
├── three/                            # Primitivas Three.js compartilhadas e cache GPU
│   ├── geometries/                   # Fábricas cacheadas de BufferGeometry (bar, chair, crate, etc.)
│   ├── instancing.js                 # Atualização de matrizes/cores em InstancedMesh
│   ├── materialCache.js              # Cache global de materiais MeshStandardMaterial
│   ├── modelBounds.js                # Cálculo rápido de bounding boxes locais
│   └── transformMath.js              # Centros locais/mundo e pivô de seleção múltipla
│
├── services/                         # Integrações, I/O de arquivos e entrada do usuário
│   ├── glb/
│   │   ├── glbBatchPopulator.js      # Reconstrução de geometrias batchadas para exportação .glb
│   │   ├── glbExporter.js            # Exportação standalone .glb com limpeza de helpers + JSON embutido
│   │   ├── glbImporter.js            # Leitura e restauração de cenas a partir de .glb/.gltf
│   │   └── glbMeshConsolidator.js    # Merge e otimização de geometrias para exportação
│   └── input/
│       └── pointerTracker.js         # Rastreamento global do ponteiro para Shift+A e popovers
│
├── state/                            # Estado global do cenário e histórico Undo/Redo
│   ├── sceneItemFactory.js           # Criação inicial de objetos e template base
│   ├── sceneOperations.js            # Transformações puras: sync de rack, multiplicação, união, clone
│   ├── sceneStorage.js               # Chaves e helpers de persistência em localStorage
│   └── useSectorStudioStore.js       # Hook principal de estado, histórico e clipboard
│
└── features/studio/                  # Módulos visuais e orquestração do editor 3D
    ├── StudioEntrypoint.jsx          # Wrapper client com next/dynamic(..., { ssr: false })
    ├── SectorStudioWorkspace.jsx     # Layout principal (MenuBar, Viewport 3D, Outliner, Propriedades)
    ├── hooks/
    │   ├── useProjectFileTransfer.js # Fluxo de salvar .glb, importar e drag-and-drop
    │   └── useStudioShortcuts.js     # Atalhos globais de teclado no estilo Blender
    ├── models/                       # Componentes R3F dos objetos do armazém e mobiliário
    │   ├── crates/                   # Modelos de carga (UlmaMediumStackModel, UlmaThinStackModel, HookCrateStackModel)
    │   ├── BoxRailColumnModel.jsx
    │   ├── DrawerShelfModel.jsx
    │   ├── PalletLoadModel.jsx
    │   ├── PalletRackModel.jsx
    │   ├── WarehouseFloorModel.jsx
    │   ├── WallModel.jsx / MetalBarModel.jsx / CubeModel.jsx / WorkstationTableModel.jsx / JoinedCompositeModel.jsx
    ├── viewport/                     # Engine R3F, batching instanciado, gizmos e controles modais
    │   ├── ViewportCanvas.jsx
    │   ├── InstancedSceneBatcher.jsx / batching/instancedBatchBuilders.js
    │   ├── SceneObjectNode.jsx
    │   ├── environment/BlenderViewportGrid.jsx
    │   ├── gizmos/ (ItemBoundingBox, GroupBoundingBox, SelectionTransformGizmo)
    │   ├── hooks/useMarqueeSelection.js
    │   ├── modals/ (InfiniteAxisGuide, ModalGrabController, ModalScaleController, TransformOverlaySvg)
    │   ├── overlays/ (ViewportToolbar, ModelCatalogPopover, ViewportStatusBar, ViewportFpsBadge)
    │   └── popups/ (TransformControlPopup, FloorMarkingPopup)
    └── panels/                       # Menus e painéis laterais
        ├── StudioMenuBar.jsx
        ├── shared/ (FileDropOverlay, StatusToast)
        ├── outliner/ (SceneOutlinerPanel, OutlinerRowRenderers, useOutlinerTree)
        └── properties/
            ├── PropertiesPanel.jsx   # Dispatcher enxuto por item.type
            ├── shared/ (ColorPicker, AddressTypeToggle, ColorPresetGrid, MetricDimensionInputs)
            └── editors/              # Editores dedicados (Pallet, Rack, BoxRail, DrawerShelf, Floor, Wall, Bar, Cube, Table, Joined)
```

---

## 3. Regras de Domínio e Precisão Numérica

### Caixa Plástica e Trilho (`crateCatalog.js` / `BoxRailColumnModel.jsx`)
- **Escala:** `FATOR_ESCALA = 1.0` (1 unidade Three.js = 1 metro real).
- **Dimensões nominais da caixa:** `0.555 m` (comprimento) × `0.36 m` (largura) × `0.24 m` (altura).
- **Gaps:** `GAP_Y = 0.003 m` (vertical) e `GAP_LATERAL = 0.009 m` (entre colunas multiplicadas).
- **Trilho e Varal:** largura acoplada às colunas, postes de seção `0.04 × 0.02 m`, suporte duplo opcional (`doubleRail` / `trilhoDuplo`) e extensão contínua para colunas adjacentes (`connectedLeft` / `connectedRight`).
- **Regra 0 caixas:** ao selecionar `0` caixas sem trilho ativo, o trilho é ligado automaticamente para evitar objeto invisível.

### Fidelidade Determinística de Cores (`deterministicColor.js`)
- Matiz (**H**) e Saturação (**S**) das cores bases oficiais (`#E0E0E0`, `#009F5A`, `#4C75B7`, `#B65241`) **nunca são distorcidas**.
- A variação por unidade usa `seedBase` determinístico (`colorSeed`, `seed`, `itemId` ou posição) alterando exclusivamente a **Luminosidade (L)**.

### Sistema de Coordenadas Blender -> Three.js
- Eixo **X (Vermelho):** largura lateral -> Three.js `position[0]`
- Eixo **Y (Verde):** profundidade no chão -> Three.js `position[2]`
- Eixo **Z (Azul):** elevação vertical -> Three.js `position[1]`
- Toda edição numérica direta de posição e rotação fica concentrada em `TransformControlPopup.jsx`.

### Múltiplas Cargas e Endereçamento (`addressCodes.js`)
- Códigos SKU: Plástica (`004`/`019`/`034`/`033`), ULMA M (`002`, máx. 12), ULMA P (`003`, máx. 24), Caixa Gancho (`030`, 9/camada, máx. 90), Gaveta GG (`026F0001`).
- Pallets usam endereço Dinâmico (`D`) por padrão; Caixas no trilho usam Fixo (`F`) por padrão.

---

## 4. Atalhos de Teclado

| Atalho | Ação |
| --- | --- |
| `W` / `B` | Modo Seleção |
| `G` / `T` | Modo Mover / Arrastar |
| `R` | Modo Rotacionar |
| `S` | Modo Escalar (para itens redimensionáveis) |
| `X` / `Y` / `Z` | Travar movimento modal no eixo correspondente |
| `Setas` | Deslocamento fino (`0.025 m`) respeitando trava de eixo |
| `Shift + A` | Abrir catálogo para adicionar modelo |
| `Shift/Ctrl + D` | Duplicar seleção |
| `Ctrl + J` | Juntar modelos redimensionáveis em União Composta |
| `Ctrl + Z` / `Ctrl + Y` / `Ctrl + Shift + Z` | Undo / Redo |
| `Ctrl + C` / `Ctrl + V` | Copiar / Colar seleção |
| `Ctrl + S` / `Ctrl + E` / `Ctrl + O` | Exportar `.glb` / Importar `.glb` |
| `Delete` / `Backspace` | Excluir seleção |
| `Escape` | Limpar trava de eixo ou cancelar seleção |
