import { ADVENTURE_BOARD_SCENES } from './board-scenes';
import { ADVENTURE_DIALOGUES, availableAdventureDialogueChoices, chooseAdventureDialogueOption,
  createAdventureDialogueProgress, currentAdventureDialogueNode, inspectAdventureDialogues, openAdventureDialogue,
  validateAdventureDialogueProgress } from './dialogue';

describe('F14-A adventure dialogue graph', () => {
  it('validates dialogue nodes, scene NPC references and the authored consequence graph', () => {
    expect(inspectAdventureDialogues()).toEqual([]);
    for (const dialogue of ADVENTURE_DIALOGUES) {
      const scene = ADVENTURE_BOARD_SCENES.find((item) => item.id === dialogue.sceneId)!;
      expect(scene.entities.find((entity) => entity.id === dialogue.npcId)?.kind).toBe('npc');
    }
  });

  it('retains an interrupted conversation and records each selected choice consequence', () => {
    const definition = ADVENTURE_DIALOGUES.find((item) => item.npcId === 'grove-guide')!;
    const opened = openAdventureDialogue(createAdventureDialogueProgress(), definition);
    const first = chooseAdventureDialogueOption(opened, definition, 'ask-whispers');
    expect(first.progress.flags).toContain('grove.heard-whispers');
    expect(first.progress.conversations['grove-guide']).toMatchObject({ nodeId: 'whispers', completed: false,
      visitedNodeIds: ['arrival', 'whispers'], chosenOptionIds: ['ask-whispers'] });
    const options = availableAdventureDialogueChoices(first.progress, definition);
    expect(options.map((item) => item.id)).toEqual(['ask-why', 'thank-guide']);
    const second = chooseAdventureDialogueOption(first.progress, definition, 'ask-why');
    expect(second.progress.flags).toContain('grove.knows-warning');
    expect(second.progress.activeNpcId).toBeNull();
    expect(second.progress.conversations['grove-guide'].completed).toBe(true);
    expect(() => openAdventureDialogue(second.progress, definition)).toThrow('concluída');
    expect(() => validateAdventureDialogueProgress(JSON.parse(JSON.stringify(second.progress)))).not.toThrow();
  });

  it('shows the crypt passage choice only after the guide entrusted the character', () => {
    const guide = ADVENTURE_DIALOGUES.find((item) => item.npcId === 'grove-guide')!;
    const crypt = ADVENTURE_DIALOGUES.find((item) => item.npcId === 'crypt-warden')!;
    const openedGuide = openAdventureDialogue(createAdventureDialogueProgress(), guide);
    const trusted = chooseAdventureDialogueOption(openedGuide, guide, 'offer-help');
    const trustClosed = chooseAdventureDialogueOption(trusted.progress, guide, 'accept-watch');
    const openedCrypt = openAdventureDialogue(trustClosed.progress, crypt);
    expect(availableAdventureDialogueChoices(openedCrypt, crypt).map((item) => item.id)).toContain('appeal-to-guide');
    const result = chooseAdventureDialogueOption(openedCrypt, crypt, 'appeal-to-guide');
    expect(result.progress.flags).toContain('crypt.trusted-by-warden');
    expect(result.choice.response).toContain('poderá passar');
  });

  it('rejects unavailable choices without mutating or advancing conversation state', () => {
    const crypt = ADVENTURE_DIALOGUES.find((item) => item.npcId === 'crypt-warden')!;
    const opened = openAdventureDialogue(createAdventureDialogueProgress(), crypt);
    const before = JSON.stringify(opened);
    expect(() => chooseAdventureDialogueOption(opened, crypt, 'appeal-to-guide')).toThrow('indisponível');
    expect(JSON.stringify(opened)).toBe(before);
    expect(currentAdventureDialogueNode(opened, crypt)?.id).toBe('threshold');
  });
});
