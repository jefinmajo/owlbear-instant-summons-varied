import OBR from '@owlbear-rodeo/sdk';
import placeCurrentMonster, { resolveCurrentMonster } from '/src/place-monsters/place-monsters.js';
import { describeSummon } from '/src/place-monsters/variants.js';
import { assetUrl } from '/src/asset-url.js';

const ID = 'dev.pages.instant-summons';
const toolID = `${ID}/tool`;
const toolModeID = `${ID}/mode`;
const toolActionID = `${ID}/action`;
const rerollActionID = `${ID}/reroll`;
const popoverID = `${ID}/popover`;

const POPOVER_WIDTH = 420;
const POPOVER_HEIGHT = 560;

function createInstantSummonsTool() {
  OBR.tool.create({
    id: toolID,
    icons: [
      {
        icon: assetUrl('circle-question-mark.svg'),
        label: 'Instant Summons',
      },
    ],
    shortcut: 'I',
    defaultMode: toolModeID,
    defaultMetadata: {
      name: null,
      source: null,
      size: null,
      // 'random' varies the token art on every summon. Switch to 'default' to
      // get the original Instant Summons behaviour back.
      variantMode: 'random',
      pinnedArt: null,
      stickyArt: null,
      // Include the alternate-interpretation pool (TooManyTokens) in the random
      // pool. Turn off to only ever use official 5etools reprints.
      useVariety: true,
      // Optional race/gender filter for alternates.
      traitFilter: null,
    }
  });
}

function createPlaceMonstersToolMode() {
  OBR.tool.createMode({
    id: toolModeID,
    icons: [
      {
        icon: assetUrl('arrow-down.svg'),
        label: 'Place Monsters',
        filter: {
          activeTools: [toolID],
        },
      },
    ],
    preventDrag: { dragging: true },
    async onToolDoubleClick(_context, event) {
      placeCurrentMonster(event.pointerPosition);
    },
  });
}

function openChooseMonsterPopover(anchorElementId) {
  OBR.popover.open({
    id: popoverID,
    height: POPOVER_HEIGHT,
    width: POPOVER_WIDTH,
    url: assetUrl('choose-monster.html'),
    anchorElementId: anchorElementId,
    anchorOrigin: {
      horizontal: 'CENTER',
      vertical: 'BOTTOM',
    },
    transformOrigin: {
      horizontal: 'CENTER',
      vertical: 'TOP',
    },
  });
}

function createChooseMonsterToolAction() {
  OBR.tool.createAction({
    id: toolActionID,
    icons: [
      {
        icon: assetUrl('circle-question-mark.svg'),
        label: 'Choose Monster',
        filter: {
          activeTools: [toolID],
        },
      },
    ],
    onClick(_, elementId) {
      openChooseMonsterPopover(elementId);
    },
  });
}

// The action is always registered, but its behaviour depends on the mode:
//
//   'sticky'  - rerolls the "Random once" token and commits it
//   'random'  - read-only preview of the next summon, no state change
//   'default' / 'pinned' - nothing to reroll; says so instead of silently
//               doing nothing or pinning a token behind the GM's back
function createRerollToolAction() {
  OBR.tool.createAction({
    id: rerollActionID,
    icons: [
      {
        icon: assetUrl('dice.svg'),
        label: 'Reroll Token Art',
        filter: {
          activeTools: [toolID],
        },
      },
    ],
    onClick: rerollOrPreview,
  });
}

async function rerollOrPreview() {
  const metadata = await OBR.tool.getMetadata(toolID);
  if (!metadata || !metadata.name || !metadata.source || !metadata.size) {
    OBR.notification.show('No monster selected yet. Pick one with the Choose Monster tool.');
    return;
  }

  const mode = metadata.variantMode || 'random';

  if (mode === 'default' || mode === 'pinned') {
    OBR.notification.show(
      mode === 'pinned'
        ? 'This token is pinned. Pick "Random each" or "Random once" to reroll.'
        : 'Token art is set to always use the default. Switch mode to reroll.',
      'INFO'
    );
    return;
  }

  if (mode === 'sticky') {
    // Clear the sticky choice first so the pick below is genuinely new rather
    // than returning the token already recorded in metadata.
    await OBR.tool.setMetadata(toolID, { stickyArt: null });

    const resolved = await resolveCurrentMonster();
    if (!resolved) return;

    const { monster, canonical, option, index } = resolved;
    await OBR.tool.setMetadata(toolID, {
      stickyArt: {
        source: option.source,
        name: option.name,
        folder: option.folder || metadata.name
      }
    });

    const label = describeSummon(monster.displayName, option, canonical, index);
    OBR.notification.show(`Now summoning: ${label}`, 'INFO');
    return;
  }

  // 'random': preview only. Every summon already rerolls, so changing state
  // here would be pointless and would silently pin a token.
  const resolved = await resolveCurrentMonster();
  if (!resolved) return;

  const { monster, canonical, option, index } = resolved;
  const label = describeSummon(monster.displayName, option, canonical, index);
  OBR.notification.show(`Next summon will be: ${label}`, 'INFO');
}

OBR.onReady(async () => {
  if (await OBR.player.getRole() == 'GM') {
    createInstantSummonsTool();
    createPlaceMonstersToolMode();
    createChooseMonsterToolAction();
    createRerollToolAction();
  }
});
