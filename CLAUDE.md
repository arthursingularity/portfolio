@AGENTS.md
@CONTEXTO_PROJETO.md

# Sector Studio 3D — Guia Rápido

Para a documentação técnica completa de arquitetura, estrutura modular de pastas, convenções e dimensões industriais, consulte [CONTEXTO_PROJETO.md](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/CONTEXTO_PROJETO.md).

## Arquitetura Modular

- `src/app/` — Somente roteamento Next.js App Router (`page.js`, `layout.js`, `globals.css`, `api/save-model/route.js`).
- `src/domain/warehouse/` — Regras de negócio puras, catálogo dimensional (`crateCatalog.js`), layouts (`crateLayouts.js`, `rackLayout.js`, `drawerShelfConfig.js`), endereçamento (`addressCodes.js`), capacidades (`modelCapabilities.js`) e cor determinística (`deterministicColor.js`).
- `src/three/` — Cache de materiais (`materialCache.js`), matrizes instanciadas (`instancing.js`), bounds/transformação (`modelBounds.js`, `transformMath.js`) e fábricas de geometrias (`geometries/`).
- `src/services/` — Pipeline `.glb` (`glb/glbExporter.js`, `glb/glbImporter.js`, `glb/glbBatchPopulator.js`, `glb/glbMeshConsolidator.js`) e utilitários de input (`input/pointerTracker.js`).
- `src/state/` — Store `useSectorStudioStore.js`, persistência (`sceneStorage.js`), criação de entidades (`sceneItemFactory.js`) e operações puras de cena (`sceneOperations.js`).
- `src/features/studio/` — Orquestração de interface (`SectorStudioWorkspace.jsx`, `StudioEntrypoint.jsx`), `hooks/`, `models/`, `viewport/` e `panels/` (`StudioMenuBar.jsx`, `outliner/`, `properties/`).

## Regras Críticas do Projeto

1. **Posicionamento e Rotação**:
   - Todo controle numérico de posição ($X, Y, Z$) e rotação reside exclusivamente em [TransformControlPopup.jsx](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/src/features/studio/viewport/popups/TransformControlPopup.jsx) (canto inferior direito do Viewport 3D).
   - [PropertiesPanel.jsx](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/src/features/studio/panels/properties/PropertiesPanel.jsx) delega apenas parâmetros específicos de cada modelo para `editors/`.

2. **Caixas Plásticas e Trilho**:
   - Especificações centralizadas em [crateCatalog.js](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/src/domain/warehouse/crateCatalog.js) (`FATOR_ESCALA = 1.0`, `CAIXA_COMPRIMENTO = 0.555`, `CAIXA_LARGURA = 0.36`, `CAIXA_ALTURA = 0.24`, `GAP_Y = 0.003`, `GAP_LATERAL = 0.009`).
   - Quantidade de caixas na coluna do trilho: **0 a 6**. Se `0`, ativa o trilho automaticamente para manter visibilidade estrutural.
   - Cores Bases Oficiais (`BOX_PALETTE_COLORS`): Branca `#E0E0E0` (`004`), Verde `#009F5A` (`019`), Azul `#4C75B7` (`034`), Vermelha `#B65241` (`033`).
   - Variação tonal determinística em [deterministicColor.js](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/src/domain/warehouse/deterministicColor.js) atuando exclusivamente na **Luminosidade ($L$)** via `seedBase`, sem distorcer matiz ($H$) ou saturação ($S$).

3. **Multiplicação de Colunas**:
   - Calculada em [sceneOperations.js](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/src/state/sceneOperations.js) e disparada por [useSectorStudioStore.js](file:///C:/Users/arthu/OneDrive/Desktop/Projetos/portfolio/portfolio/src/state/useSectorStudioStore.js), herdando fielmente o estado (`rail`, `varal`, `doubleRail`) do modelo de origem.

4. **Estética**:
   - Vercel Engineering Aesthetic: tema escuro neutro, bordas sutis de `1px`, tipografia monospaçada funcional e zero poluição decorativa.
