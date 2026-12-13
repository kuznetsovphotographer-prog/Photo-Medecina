import test from 'node:test';
import assert from 'node:assert/strict';
import { MEDICAL_MODELS, PARTICLE_COUNT, mix3, morphState, projectMedical } from '../src/lib/medical-morph.ts';

test('all four instruments retain finite three-dimensional geometry and an equal morph budget', () => {
  assert.equal(MEDICAL_MODELS.length, 4);
  for (const model of MEDICAL_MODELS) {
    assert.equal(model.particles.length, PARTICLE_COUNT);
    for (const { position } of model.particles) for (const coordinate of position) assert.ok(Number.isFinite(coordinate) && Math.abs(coordinate) <= .851);
    for (let axis = 0; axis < 3; axis++) {
      const values = model.particles.map(p => p.position[axis]);
      assert.ok(Math.max(...values) - Math.min(...values) > .2, `${model.id} is flat on axis ${axis}`);
    }
  }
});

test('particles meet continuously across every object boundary, including the loop seam', () => {
  function sample(time, particle) {
    const s = morphState(time);
    return mix3(MEDICAL_MODELS[s.index].particles[particle].position, MEDICAL_MODELS[s.next].particles[particle].position, s.blend);
  }
  for (const boundary of [8, 16, 24, 32]) for (let i = 0; i < PARTICLE_COUNT; i += 13) {
    assert.ok(Math.hypot(...sample(boundary - .0001, i).map((v, j) => v - sample(boundary, i)[j])) < .00001);
  }
});

test('a complete axial turn returns every point to the same projected position and depth', () => {
  for (const model of MEDICAL_MODELS) for (let i = 0; i < PARTICLE_COUNT; i += 17) {
    const p = model.particles[i].position, a = projectMedical(p, .68), b = projectMedical(p, .68 + Math.PI * 2);
    for (const key of ['x', 'y', 'depth']) assert.ok(Math.abs(a[key] - b[key]) < 1e-12);
  }
});
