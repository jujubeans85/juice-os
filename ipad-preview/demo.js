// Included only in the isolated preview build. No automatic restore or writes.
function testPanel(){
 const sample=new File([Uint8Array.from(atob('__NOTE__'),c=>c.charCodeAt(0))],'Moon-note.juice',{type:'application/octet-stream'});
 const proof=new Blob([atob('__PROOF__')],{type:'application/json'});
 const pass=$el('code','trial-pass','lime paper moon 42');
 show('Backup test',null,heading('1.1 preview · separate storage'),
  help('Use the fictional Moon receipt note. Your live JUICE OS stays separate. Keep personal backups out of this test.'),
  group(action('Try sample',()=>backup.trySample(sample),'strong','star'),action('Back up to Files',backup.create,'','download')),
  help('Sample password'),pass,
  help('Choose Check file, then Review restore and Add this item. Open Moon receipt on the dock to find the penguin.'),
  action('Verify or restore a file',backup.choose),
  heading('Test with Files'),
  group(action('Save sample',()=>download(sample,sample.name)),action('Save receipt',()=>download(proof,'Moon-receipt.json'))),
  help('To check the saved copy, open Verify or restore a file, select Moon-note.juice, then use File fingerprint and Compare saved receipt.'))
}
$('testBackup').onclick=protect(testPanel);
