import assert from 'node:assert/strict';
import fengari from 'fengari';
import interop from 'fengari-interop';
import { createLuaRuntime } from './lua-runtime.js';
import { readLuaScript, writeLuaScript, adoptLuaScript } from './lua-script-store.js';

const engine=createLuaRuntime(fengari,interop);
let total=0,hudText='',effect=null,particleSettings=null,shaderCall=null;let hudCallback=null,areaCallback=null;
const host={self:{name:'obj'},Vector2:(x=0,y=0)=>({x,y}),Vector3:(x=0,y=0,z=0)=>({x,y,z}),Color:(value)=>value,Input:{is_action_pressed:(key)=>key==='jump'},Time:{get_ticks_msec:()=>123},body_entered:{connect:callback=>{areaCallback=(body)=>callback.apply(body,[]);}},print:(...args)=>{total=args.join(' ');},add_cube:()=>({}),add_hud_text:(text)=>{hudText=text;},on_hud_pressed:(label,callback)=>{hudCallback=callback;},create_post_process:settings=>{effect={enabled:settings.get('enabled'),bloom:settings.get('bloom')};},create_particles:settings=>{particleSettings={count:settings.get('count'),preset:settings.get('preset'),spread:settings.get('spread'),gravity:settings.get('gravity')};},create_shader_material:(vertex,fragment)=>{shaderCall={vertex,fragment};return {isShaderMaterial:true,uniforms:{}};},apply_shader:material=>material?.isShaderMaterial,set_shader_uniform:(material,key,value)=>{material.uniforms[key]={value};return true;}};
const instance=engine.run(`local sum = 0
local clicked = 0
for i = 1, 5 do sum = sum + i end
local values = {2, 4, 6}
local twice = function(v) return v * 2 end
local mt = {__add = function(a, b) return {value = a.value + b.value} end}
local point = setmetatable({value = sum}, mt) + setmetatable({value = 1}, mt)
function _ready() print(sum, twice(values[2]), point.value, Input.is_action_pressed("jump")); add_hud_text("HUD OK", 5, 5); create_post_process({enabled=true, bloom=0.7}); create_particles({count=240,preset="sparks",spread=3,gravity=-9.8}); local shader=create_shader_material("vertex code", "fragment code"); set_shader_uniform(shader,"uTime",3.5); on_hud_pressed("GO", function() clicked = clicked + 1; print("clicked", clicked) end); body_entered.connect(function(body) print("entered", body.name) end) end
function _process(delta) print(delta) end`,host);
assert.equal(total,'15 8 16 true');assert.equal(hudText,'HUD OK');assert.deepEqual(effect,{enabled:true,bloom:0.7});assert.deepEqual(particleSettings,{count:240,preset:'sparks',spread:3,gravity:-9.8});assert.deepEqual(shaderCall,{vertex:'vertex code',fragment:'fragment code'});assert.equal(typeof hudCallback,'function');hudCallback();assert.equal(total,'clicked 1');assert.equal(typeof areaCallback,'function');areaCallback({name:'Enemy'});assert.equal(total,'entered Enemy');
assert.equal(typeof instance.callbacks.process,'function');instance.callbacks.process(0.25);assert.equal(total,'0.25');
assert.match(engine.version,/^Lua 5\.3 \(Fengari/);
engine.run('function _ready() print(tostring(_G), tostring(os), tostring(io), tostring(debug), tostring(package)) end',host);assert.equal(total,'nil nil nil nil nil');
assert.throws(()=>engine.run('function (','script.lua'),/syntax|near|expected/i);
const cube={userData:{}},sphere={userData:{}},legacy={userData:{scriptLanguage:'mg',script:'func _ready(): pass'}};writeLuaScript(cube,'function _ready() print("cube") end');writeLuaScript(sphere,'function _ready() print("sphere") end');assert.notEqual(readLuaScript(cube),readLuaScript(sphere));assert.equal(adoptLuaScript(legacy),'');assert.match(legacy.userData.scriptVariants.mg,/func _ready/);assert.equal(readLuaScript(cube),'function _ready() print("cube") end');
console.log('Lua 5.3 VM tests passed: syntax, loops, tables, closures, metatables, callbacks, HUD, errors and per-object scripts.');
