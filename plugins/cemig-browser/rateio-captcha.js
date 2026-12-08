(function(){
 if(location.protocol!=='https:'||(location.port&&location.port!=='443')||!['atende.cemig.com.br','www.atende.cemig.com.br'].includes(location.hostname)||!/^\/(?:Login\/?)?$/i.test(location.pathname)||!document.body)return null;
 if(/Verify you are human|Performing security verification|verification.*expired|verifica[çc][aã]o.*expir/i.test(document.body.innerText))return null;
 var modal=document.querySelector('#modalLoginComSenha');if(!modal||!modal.getClientRects().length)return null;
 function official(f){try{var u=new URL(f.src);return u.protocol==='https:'&&['www.google.com','www.recaptcha.net'].includes(u.hostname)&&['/recaptcha/enterprise/anchor','/recaptcha/api2/anchor'].includes(u.pathname);}catch(e){return false;}}
 var frames=Array.from(modal.querySelectorAll('iframe[src]')).filter(official);
 if(frames.length===0)frames=Array.from(document.querySelectorAll('iframe[src]')).filter(function(f){return official(f)&&f.getClientRects().length>0&&getComputedStyle(f).visibility!=='hidden';});
 var frame=frames[0]||null;
 var widget=modal.querySelector('[data-sitekey]')||document.querySelector('[data-sitekey]');
 var key=frame?new URL(frame.src).searchParams.get('k'):(widget&&widget.dataset.sitekey);
 if(!/^[a-zA-Z0-9_-]{20,200}$/.test(key||''))return JSON.stringify({manual:true,motivo:frame?'CHAVE_PUBLICA_NAO_IDENTIFICADA':'IFRAME_NAO_IDENTIFICADO',iframes:modal.querySelectorAll('iframe[src]').length});
 var isEnterprise=frame?new URL(frame.src).pathname.includes('enterprise'):!!document.querySelector('script[src*="recaptcha/enterprise"]');
 return JSON.stringify({websiteURL:location.origin+location.pathname,websiteKey:key,userAgent:navigator.userAgent,tipo:isEnterprise?'RecaptchaV2EnterpriseTask':'RecaptchaV2Task',s:widget&&widget.dataset.s||undefined});
})();
