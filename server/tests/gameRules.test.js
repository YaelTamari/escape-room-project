// בדיקות יחידה לחוקי המשחק (בלי DB ובלי שרת)
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildStageMap } from '../services/gameRules.js';

test('buildStageMap: חדר הושלם רק כשכל השלבים הושלמו (גם למנהלת)', () => {
    const stages = [{ id: 1, completed_at: '2026-01-01' }, { id: 2, completed_at: null }];
    assert.equal(buildStageMap(stages).roomCompleted, false);
    assert.equal(buildStageMap(stages, { bypassLocks: true }).roomCompleted, false);
    assert.equal(buildStageMap([]).roomCompleted, false);
    assert.equal(buildStageMap(stages.map(s => ({ ...s, completed_at: 'x' }))).roomCompleted, true);
});

test('buildStageMap: השלב הנוכחי הוא הראשון שלא נפתר, ורק הוא והקודמים פתוחים', () => {
    const map = buildStageMap([{ id: 1, completed_at: 'x' }, { id: 2, completed_at: null }, { id: 3, completed_at: null }]);
    assert.equal(map.currentStage, 2);
    assert.deepEqual(map.stages.map(s => s.unlocked), [true, true, false]);
});
