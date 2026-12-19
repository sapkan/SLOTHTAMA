const { test }=require('node:test');
const assert=require('node:assert/strict');
const { initialSave, advance, applyAction, normalizeSave }=require('./stats');
const { needs, RECOVERY }=require('./wellness');
const items=require('./items.json');
const hour=3600000;
const act=(save,tool)=>applyAction(save,{type:'tend',tool},items);

test('one leaf per stroke, one bond per finished task and only one daily bonus',()=>{
  const first=initialSave(0);
  assert.deepEqual(needs(first.wellness),{brush:2,cloth:1,water:1,medicine:0});
  const stroke=act(first,'brush');
  assert.equal(first.wellness.leaves,2);
  assert.equal(stroke.wellness.bond,0);
  const clean=act(act(act(stroke,'brush'),'cloth'),'water');
  assert.equal(clean.wellness.bond,3);
  assert.equal(clean.stats.coins,first.stats.coins+15);
  for(const tool of ['brush','cloth','water','medicine','unknown','__proto__']) {
    assert.throws(()=>act(clean,tool));
  }
  assert.throws(()=>applyAction(first,{type:'dye',color:'Rose'}));
  const dyed=applyAction(clean,{type:'dye',color:'Rose'});
  assert.deepEqual(normalizeSave(dyed,hour,items),dyed);
  const meal=applyAction(clean,{type:'feed'});
  assert.equal(meal.wellness.leaves,1);
  assert.equal(advance(clean,31*60000).wellness.leaves,1);
});

test('illness takes sustained exposure, one dose starts a saved recovery and care prevents sniffles',()=>{
  const first=initialSave(hour);
  const dirty=advance(first,hour*3);
  assert.equal(needs(dirty.wellness).medicine,0);
  const sick=advance(first,hour*5);
  assert.equal(needs(sick.wellness).medicine,1);
  let protectedPet=first;
  for (let i=1;i<=8;i++) {
    protectedPet=advance(protectedPet,hour*(1+i/2));
    protectedPet=act(protectedPet,'brush');
    if(needs(protectedPet.wellness).water) protectedPet=act(protectedPet,'water');
  }
  assert.equal(protectedPet.wellness.strain,0);
  const treated=act(sick,'medicine');
  assert.equal(treated.wellness.recoveringUntil,sick.updatedAt+RECOVERY);
  assert.throws(()=>act(treated,'medicine'));
  const reloaded=normalizeSave(treated,treated.updatedAt,items);
  assert.equal(advance(reloaded,sick.updatedAt+RECOVERY).wellness.recoveringUntil,0);
  assert.equal(needs(reloaded.wellness).medicine,0);
});

test('older saves receive starter care and invalid wellness values cannot unlock colors',()=>{
  const old=initialSave(100);
  delete old.wellness;
  old.dye='Honey';
  const save=normalizeSave(old,200,items);
  assert.equal(save.wellness.bond,0);
  assert.equal(save.dye,'Original');
  old.wellness={bond:-3,leaves:100,spots:-1,thirst:NaN};
  assert.deepEqual(needs(normalizeSave(old,200,items).wellness),{brush:3,cloth:0,water:1,medicine:0});
});
