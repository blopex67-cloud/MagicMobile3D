import assert from 'node:assert/strict';
import {createLuaArtifactRegistry} from './lua-artifacts.js';
const registry=createLuaArtifactRegistry(),player={},enemy={};let playerHud=0,playerParticles=0,enemyHud=0;
registry.track(player,()=>playerHud++);registry.track(player,()=>playerParticles++);registry.track(enemy,()=>enemyHud++);
assert.equal(registry.has(player),true);assert.equal(registry.size(player),2);assert.equal(registry.clear(player),2);assert.equal(playerHud,1);assert.equal(playerParticles,1);assert.equal(enemyHud,0);assert.equal(registry.clear(player),0);assert.equal(registry.has(enemy),true);assert.equal(registry.clearAll(),1);assert.equal(enemyHud,1);assert.equal(registry.has(enemy),false);
console.log('Lua artifact ownership tests passed: per-object isolation, cleanup and idempotence.');
