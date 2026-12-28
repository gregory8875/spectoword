export const example={
  suites:[{title:'checkout.spec.ts',suites:[{title:'Checkout',specs:[
    ['Add coffee to basket','expected',['passed']],
    ['Collect in store without delivery fee','unexpected',['failed']],
    ['Apply a voucher','flaky',['failed','passed']],
    ['Confirm payment','skipped',['skipped']],
    ['Restore the cart after reload','expected',['passed']],
    ['Display the VAT summary','expected',['passed']]
  ].map(([title,status,tries],index)=>({title,tests:[{projectName:'Chromium',expectedStatus:status==='skipped'?'skipped':'passed',status,results:tries.map((s,retry)=>({status:s,retry,duration:s==='skipped'?0:780+127*index+retry*50,attachments:[]}))}]}))}]}],
  errors:[],stats:{expected:3,unexpected:1,skipped:1,flaky:1}
}
