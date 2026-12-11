(function(access){
    if(location.protocol!=='https:'||(location.port&&location.port!=='443')||
       !['atende.cemig.com.br','www.atende.cemig.com.br'].includes(location.hostname)||
       !/^\/(?:Login\/?)?$/i.test(location.pathname))return;
    function fill(input,value){
     if(!input||!value||!input.getClientRects().length||input.disabled||input.readOnly||
        input.value||input.dataset.andradeFilled)return;
     input.dataset.andradeFilled='true';
     Object.getOwnPropertyDescriptor(HTMLInputElement.prototype,'value').set.call(input,value);
     input.dispatchEvent(new Event('input',{bubbles:true}));
     input.dispatchEvent(new Event('change',{bubbles:true}));
    }
    var login=access.login;
    if(/^[0-9.\/-]+$/.test(login)){
     var digits=login.replace(/\D/g,'');
     if(digits.length===11){
      login=digits.slice(0,3)+'.'+digits.slice(3,6)+'.'+digits.slice(6,9)+'-'+digits.slice(9);
     }else if(digits.length===14){
      login=digits.slice(0,2)+'.'+digits.slice(2,5)+'.'+digits.slice(5,8)+'/'+digits.slice(8,12)+'-'+digits.slice(12);
     }
    }
    fill(document.querySelector('#acesso'),login);
    var modal=document.querySelector('#modalLoginComSenha');
    if(!modal||!modal.getClientRects().length){
     var user=document.querySelector('#acesso');
     var open=document.querySelector('#btnEntrarComSenha');
     if(user&&user.value===login&&open&&!open.disabled&&open.getClientRects().length&&
        !window.__andradeReadingPasswordOpened){
      window.__andradeReadingPasswordOpened=true;
      open.click();
     }
     return;
    }
    var user=modal.querySelector('#acessoModalSenhaValor');
    if(!user)return;
    fill(user,login);
    var normalize=function(value){
     var text=value.trim().toLowerCase();
     return /^[0-9.\/-]+$/.test(text)?text.replace(/\D/g,''):text;
    };
    if(normalize(user.value)===normalize(access.login)){
     fill(modal.querySelector('#senhaModal'),access.senha);
     if (/Verify you are human|Performing security verification/i.test(document.body.innerText)) return "VERIFICACAO_HUMANA";
     const verificacao = Array.from(modal.querySelectorAll('iframe')).some(frame =>
       frame.getClientRects().length && /recaptcha|captcha/i.test(frame.title + " " + frame.getAttribute("src")));
     // Usuário e senha preenchidos: o app chama o CapMonster e injeta o token antes de entrar.
     const resposta = modal.querySelector('textarea[name="g-recaptcha-response"]') ||
       document.querySelector('textarea[name="g-recaptcha-response"]');
     if (verificacao && (!resposta || resposta.value.length < 20)) return "CAPTCHA";
     const entrar = Array.from(modal.querySelectorAll("button")).filter(button =>
       button.getClientRects().length && !button.disabled && button.textContent.trim() === "Entrar");
     if (entrar.length === 1 && modal.querySelector('#senhaModal')?.value === access.senha &&
         !window.__andradeFaltaLuzLoginEnviado) {
       window.__andradeFaltaLuzLoginEnviado = true;
       entrar[0].click();
     }
    }
   })(__ANDRADE_CONFIG__);
