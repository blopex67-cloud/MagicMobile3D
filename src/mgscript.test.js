import assert from 'node:assert/strict';
import { compileMG } from './mgscript.js';

const sample = `extends Node3D
@export var speed: float = 4.0
func _ready():
    add_hud_text("literal and not $Node", 5, 5)
func _process(delta: float):
    var direction: Vector3 = Vector3(joystick_x(), 0, joystick_y())
    position += direction * speed * delta
`;
const compiled = compileMG(sample);
assert.match(compiled.code, /api\.exportValue\("speed",4\.0\)/);
assert.match(compiled.code, /"literal and not \$Node"/);
assert.match(compiled.code, /position\.add\(mgVectorScale\(direction,speed \* delta\)\)/);
assert.doesNotThrow(() => new Function('api', 'THREE', `return (async()=>{${compiled.code}\n})()`));
assert.throws(() => compileMG('match value:\n    1:\n        print("unsupported")'), /no soportada/);
console.log('Magic GDScript translator smoke tests passed');
