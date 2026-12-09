import {test} from 'node:test';
import assert from 'node:assert/strict';
import {INITIAL_CLASSES} from '../src/data/initialData';
import {getDefaultSubjectsForClass} from '../src/data/curriculumSubjects';
import {SMP_MUKIM_REKAP_CLASSES} from '../src/data/smpMukimRekap';

test('SMP Mukim report and grading defaults use the uploaded recap for all 19 classes',()=>{
  for(const id of SMP_MUKIM_REKAP_CLASSES){
    assert.ok(INITIAL_CLASSES.some(c=>c.id===id));
    const subjects=getDefaultSubjectsForClass(id);
    assert.equal(subjects.length,id[0]==='2'?25:24);
    assert.equal(subjects[0].nameId,'Tamrin Lughoh');
    assert.deepEqual(subjects.slice(-3).map(s=>s.category),['lisan','lisan','lisan']);
  }
  assert.ok(getDefaultSubjectsForClass('vii-3-fd-pi').some(s=>s.nameId==='Tahfiz'));
});
