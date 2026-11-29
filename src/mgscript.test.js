import assert from 'node:assert/strict';
import { compileMG } from './mgscript.js';
import { readMGScript, writeMGScript } from './mgscript-store.js';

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
const cube={userData:{}},plane={userData:{}};
writeMGScript(cube,'extends Node3D\nfunc _ready():\n    print("cube")');
writeMGScript(plane,'extends Node3D\nfunc _ready():\n    print("plane")');
assert.match(readMGScript(cube),/print\("cube"\)/);
assert.match(readMGScript(plane),/print\("plane"\)/);
writeMGScript(cube,'cube edited');
assert.equal(readMGScript(plane),'extends Node3D\nfunc _ready():\n    print("plane")');
assert.equal(readMGScript(cube),'cube edited');
console.log('Magic GDScript translator and per-object script storage tests passed');
