import {test} from 'node:test'
import assert from 'node:assert/strict'
import {validateProjects} from '../dist/validation.js'
test('extension validates read-only project messages',()=>{assert.equal(validateProjects([{id:'a',name:'猫',shots:[{id:'s',title:'Mập',image_prompt:'a',video_prompt:'b',model_id:'m'}]}]),true);assert.equal(validateProjects([{id:'a',name:'x',shots:[{id:'s',image_prompt:5}]}]),false);assert.equal(validateProjects({shots:[]}),false)})
