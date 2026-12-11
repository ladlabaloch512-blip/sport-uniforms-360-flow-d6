
document.querySelectorAll('[data-menu-btn]').forEach(function(b){
  b.addEventListener('click',function(){
    var t=document.querySelector(b.getAttribute('data-menu-btn'));
    var open=t.classList.toggle('open');
    b.setAttribute('aria-expanded',open);
    document.body.classList.toggle('menu-open',open);
  });
});
document.querySelectorAll('.drawer a').forEach(function(a){
  a.addEventListener('click',function(){
    document.querySelectorAll('.drawer.open').forEach(function(d){d.classList.remove('open')});
    document.body.classList.remove('menu-open');
    document.querySelectorAll('[data-menu-btn]').forEach(function(b){b.setAttribute('aria-expanded','false')});
  });
});
document.querySelectorAll('[data-quote-form]').forEach(function(f){
  f.addEventListener('submit',function(e){
    e.preventDefault();
    var parts=['Hello Sport Uniforms 360, I would like a quote.'];
    f.querySelectorAll('[data-msg]').forEach(function(el){
      if(el.value){parts.push(el.getAttribute('data-msg')+': '+el.value);}
    });
    f.querySelectorAll('input[type="file"][data-msg-file]').forEach(function(el){
      if(el.files && el.files.length){parts.push(el.getAttribute('data-msg-file')+': '+el.files[0].name);}
    });
    window.open('https://wa.me/14067438678?text='+encodeURIComponent(parts.join(' ')),'_blank');
  });
});
/* Upload box (D5 quote form): show the chosen file name; drag and drop works.
   The file itself is never uploaded anywhere - only its name joins the
   WhatsApp message when the form is submitted. */
document.querySelectorAll('.uploadbox input[type="file"]').forEach(function(inp){
  var box=inp.closest('.uploadbox');
  var nameEl=box.querySelector('.up-name');
  function show(){
    if(inp.files && inp.files.length){
      nameEl.textContent='Selected: '+inp.files[0].name;
      nameEl.hidden=false;
    }
  }
  inp.addEventListener('change',show);
  box.addEventListener('dragover',function(e){e.preventDefault();box.classList.add('drag');});
  box.addEventListener('dragleave',function(){box.classList.remove('drag');});
  box.addEventListener('drop',function(e){
    e.preventDefault();box.classList.remove('drag');
    if(e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files.length){
      try{inp.files=e.dataTransfer.files;}catch(_){}
      show();
    }
  });
});
/* Customizer chips: single-select per group, choices go out on WhatsApp. */
document.querySelectorAll('[data-chip-group]').forEach(function(g){
  g.querySelectorAll('.chip').forEach(function(ch){
    ch.addEventListener('click',function(){
      g.querySelectorAll('.chip').forEach(function(c){c.classList.remove('sel')});
      ch.classList.add('sel');
    });
  });
});
/* Multi-select chip groups (D2 customiser, Team Details): each chip toggles
   on its own and the selected set joins the WhatsApp message. */
document.querySelectorAll('[data-chip-multi]').forEach(function(g){
  g.querySelectorAll('.chip').forEach(function(ch){
    ch.addEventListener('click',function(){ch.classList.toggle('sel')});
  });
});
document.querySelectorAll('[data-customizer-send]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var panel=btn.closest('[data-customizer]');
    var parts=['Hello Sport Uniforms 360, here are my kit choices.'];
    panel.querySelectorAll('[data-chip-group]').forEach(function(g){
      var sel=g.querySelector('.chip.sel');
      if(sel){parts.push(g.getAttribute('data-chip-group')+': '+sel.textContent.trim());}
    });
    panel.querySelectorAll('[data-chip-multi]').forEach(function(g){
      var sels=[];
      g.querySelectorAll('.chip.sel').forEach(function(c){sels.push(c.textContent.trim());});
      if(sels.length){parts.push(g.getAttribute('data-chip-multi')+': '+sels.join(', '));}
    });
    panel.querySelectorAll('select[data-msg]').forEach(function(el){
      if(el.value){parts.push(el.getAttribute('data-msg')+': '+el.value);}
    });
    panel.querySelectorAll('.swatch.sel').forEach(function(sw){
      parts.push('Colour: '+sw.getAttribute('data-colour'));
    });
    window.open('https://wa.me/14067438678?text='+encodeURIComponent(parts.join(' ')),'_blank');
  });
});
document.querySelectorAll('[data-customizer] .swatch').forEach(function(sw){
  sw.addEventListener('click',function(){
    var panel=sw.closest('[data-customizer]');
    if(!panel){return;}
    panel.querySelectorAll('.swatch').forEach(function(s){s.classList.remove('sel')});
    sw.classList.add('sel');
  });
});
/* Measured-height animation for FAQ + expanding details, both directions.
   JS-off fallback: native <details> toggling still works untouched. */
document.querySelectorAll('details[data-hanim]').forEach(function(det){
  var summary=det.querySelector('summary');
  var body=det.querySelector('.faq-body,.det-body');
  if(!summary||!body){return;}
  var busy=false;
  function cleanup(){body.style.height='';body.style.transition='';body.style.overflow='';busy=false;}
  summary.addEventListener('click',function(e){
    e.preventDefault();
    if(busy){return;}
    busy=true;
    if(!det.open){
      det.open=true;
      body.style.overflow='hidden';
      body.style.height='0px';
      var target=body.scrollHeight;
      requestAnimationFrame(function(){requestAnimationFrame(function(){
        body.style.transition='height .34s ease';body.style.height=target+'px';});});
      setTimeout(cleanup,380);
    }else{
      body.style.overflow='hidden';
      body.style.height=body.scrollHeight+'px';
      requestAnimationFrame(function(){requestAnimationFrame(function(){
        body.style.transition='height .34s ease';body.style.height='0px';});});
      setTimeout(function(){det.open=false;cleanup();},380);
    }
  });
});
/* Entrance motion: transform-only, from a fully visible state, JS-added pre-state. */
if('IntersectionObserver' in window){
  var io=new IntersectionObserver(function(entries){
    entries.forEach(function(en){
      if(en.isIntersecting){en.target.classList.add('inview');io.unobserve(en.target);}
    });
  },{threshold:0.12});
  document.querySelectorAll('[data-anim]').forEach(function(el){
    el.classList.add('anim-pre');io.observe(el);
  });
}

/* D6 collection sliders: arrow buttons scroll the track; touch swipe is
   native (the track is a scrollable row, so JS-off keeps every card
   reachable and visible). */
document.querySelectorAll('[data-slider]').forEach(function(w){
  var track=w.querySelector('.track');
  var prev=w.parentElement.querySelector('[data-prev]');
  var next=w.parentElement.querySelector('[data-next]');
  if(!track||!prev||!next){return;}
  function step(){return Math.max(240,Math.min(track.clientWidth*0.85,640));}
  function upd(){
    prev.disabled=track.scrollLeft<=4;
    next.disabled=track.scrollLeft+track.clientWidth>=track.scrollWidth-4;
  }
  prev.addEventListener('click',function(){track.scrollBy({left:-step(),behavior:'smooth'});});
  next.addEventListener('click',function(){track.scrollBy({left:step(),behavior:'smooth'});});
  var tick=false;
  track.addEventListener('scroll',function(){
    if(!tick){tick=true;requestAnimationFrame(function(){upd();tick=false;});}
  });
  window.addEventListener('resize',upd);
  upd();
});

// D6 Home hero slider: arrows, dots, swipe (native scroll) and gentle
// auto-advance that pauses on interaction. Content is visible without JS.
(function(){
  var track=document.querySelector('[data-hero-track]');
  if(!track)return;
  var slides=track.children.length;
  var dots=[].slice.call(document.querySelectorAll('[data-hero-dot]'));
  var idx=0,timer=null;
  function go(i){
    idx=(i+slides)%slides;
    track.scrollTo({left:track.clientWidth*idx,behavior:'smooth'});
    dots.forEach(function(d,j){d.classList.toggle('act',j===idx);});
  }
  function restart(){clearInterval(timer);timer=setInterval(function(){go(idx+1);},6000);}
  var prev=document.querySelector('[data-hero-prev]');
  var next=document.querySelector('[data-hero-next]');
  if(prev)prev.addEventListener('click',function(){go(idx-1);restart();});
  if(next)next.addEventListener('click',function(){go(idx+1);restart();});
  dots.forEach(function(d,i){d.addEventListener('click',function(){go(i);restart();});});
  var ticking=false;
  track.addEventListener('scroll',function(){
    if(ticking)return;ticking=true;
    requestAnimationFrame(function(){
      var i=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));
      if(i!==idx){idx=Math.min(slides-1,Math.max(0,i));
        dots.forEach(function(d,j){d.classList.toggle('act',j===idx);});}
      ticking=false;
    });
  },{passive:true});
  track.addEventListener('pointerdown',restart);
  restart();
})();

// Sample newsletter: honest local confirmation, no data leaves the page.
(function(){
  var form=document.querySelector('[data-newsletter-form]');
  if(!form)return;
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var note=document.querySelector('[data-newsletter-note]');
    if(note)note.textContent='Sample form only. Connect an email service to collect subscriptions.';
    form.reset();
  });
})();

/* D6 store: collection search/sort/view, product gallery/options/tabs.
   Everything degrades without JS: cards and panels stay visible. */
(function(){
  var grid=document.querySelector('[data-store-grid]');
  if(grid){
    var cards=[].slice.call(grid.children);
    var empty=document.querySelector('[data-store-empty]');
    var showing=document.querySelector('[data-showing]');
    function refresh(){
      var vis=cards.filter(function(c){return !c.hidden;}).length;
      if(empty)empty.hidden=vis>0;
      if(showing)showing.textContent='Showing '+vis+' of '+cards.length+' sample products';
    }
    var form=document.querySelector('[data-store-search]');
    var input=document.querySelector('[data-search-input]');
    if(form&&input){
      form.addEventListener('submit',function(ev){ev.preventDefault();});
      input.addEventListener('input',function(){
        var q=input.value.trim().toLowerCase();
        cards.forEach(function(c){
          c.hidden=q!==''&&(c.getAttribute('data-title')||'').indexOf(q)===-1;
        });
        refresh();
      });
    }
    var sort=document.querySelector('[data-store-sort]');
    if(sort)sort.addEventListener('change',function(){
      var sorted=cards.slice();
      if(sort.value==='az')sorted.sort(function(a,b){return a.dataset.title.localeCompare(b.dataset.title);});
      if(sort.value==='za')sorted.sort(function(a,b){return b.dataset.title.localeCompare(a.dataset.title);});
      sorted.forEach(function(c){grid.appendChild(c);});
    });
    document.querySelectorAll('[data-view]').forEach(function(btn){
      btn.setAttribute('aria-pressed',btn.classList.contains('act')?'true':'false');
      btn.addEventListener('click',function(){
        document.querySelectorAll('[data-view]').forEach(function(b){
          b.classList.toggle('act',b===btn);
          b.setAttribute('aria-pressed',b===btn?'true':'false');
        });
        grid.classList.toggle('list-view',btn.getAttribute('data-view')==='list');
      });
    });
    refresh();
  }
  var main=document.querySelector('[data-gallery-main]');
  if(main){
    document.querySelectorAll('[data-thumb]').forEach(function(t){
      t.addEventListener('click',function(){
        main.src=t.getAttribute('data-thumb');
        document.querySelectorAll('[data-thumb]').forEach(function(x){x.classList.toggle('act',x===t);});
      });
    });
  }
  var product=document.querySelector('[data-product]');
  if(product){
    var order=document.querySelector('[data-order-btn]');
    var qtyInput=document.querySelector('[data-qty-input]');
    function chosen(sel,attr){
      var el=product.querySelector(sel+' .act');
      return el?el.getAttribute(attr):'';
    }
    function upd(){
      var qty=Math.max(1,parseInt(qtyInput.value,10)||1);
      qtyInput.value=qty;
      var text='Hello Sport Uniforms 360, I want to order this sample design: '
        +product.getAttribute('data-title')+' ('+product.getAttribute('data-category')
        +'). Size: '+chosen('[data-size-row]','data-size')
        +', Colour: '+chosen('[data-colour-row]','data-colour')
        +', Quantity: '+qty+'. Please confirm the price.';
      order.href='https://wa.me/14067438678?text='+encodeURIComponent(text);
    }
    /* Delegated option wiring: one handler on the product block, so a
       size/colour tap can never be lost to a missing per-button binding.
       The row is found from the tapped button itself. */
    product.addEventListener('click',function(ev){
      var btn=ev.target.closest('[data-size-row] .opt-btn, [data-colour-row] .swatch');
      if(!btn||!product.contains(btn)){return;}
      var row=btn.closest('[data-size-row],[data-colour-row]');
      if(!row){return;}
      row.querySelectorAll('button').forEach(function(b){
        b.classList.toggle('act',b===btn);
        b.setAttribute('aria-pressed',b===btn?'true':'false');
      });
      upd();
    });
    var minus=document.querySelector('[data-qty-minus]');
    var plus=document.querySelector('[data-qty-plus]');
    if(minus)minus.addEventListener('click',function(){qtyInput.value=Math.max(1,(parseInt(qtyInput.value,10)||1)-1);upd();});
    if(plus)plus.addEventListener('click',function(){qtyInput.value=(parseInt(qtyInput.value,10)||1)+1;upd();});
    if(qtyInput)qtyInput.addEventListener('change',upd);
    upd();
  }
  document.querySelectorAll('[data-tab]').forEach(function(btn){
    btn.addEventListener('click',function(){
      document.querySelectorAll('[data-tab]').forEach(function(b){
        b.classList.toggle('act',b===btn);
        b.setAttribute('aria-selected',b===btn?'true':'false');
      });
      document.querySelectorAll('[data-panel]').forEach(function(p){
        p.hidden=p.getAttribute('data-panel')!==btn.getAttribute('data-tab');
      });
    });
  });
})();


