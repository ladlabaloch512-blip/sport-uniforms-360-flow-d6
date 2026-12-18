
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
/* v28 quote form (Snow order): validate clearly, the data layer
   saves the request to the Quote Inbox, then a success panel offers
   the prefilled WhatsApp send. No dead click, no auto-open. */
(function(){
  var params=new URLSearchParams(window.location.search);
  var product=params.get('product');
  document.querySelectorAll('[data-quote-form]').forEach(function(f){
    var wrap=f.closest('.quote-wrap');
    var success=wrap?wrap.querySelector('[data-quote-success]'):null;
    var err=f.querySelector('[data-quote-error]');
    if(product&&f.elements.garment&&!f.elements.garment.value){
      f.elements.garment.value=product;
    }
    function val(n){var el=f.elements[n];return el?el.value.trim():'';}
    function fail(msg,el){
      if(err){err.textContent=msg;err.hidden=false;}
      f.querySelectorAll('[aria-invalid]').forEach(function(x){
        x.removeAttribute('aria-invalid');});
      if(el){el.setAttribute('aria-invalid','true');el.focus();}
    }
    f.addEventListener('submit',function(e){
      e.preventDefault();
      if(!val('name'))return fail('Please add your name.',f.elements.name);
      if(!val('sport'))return fail('Please select your sport.',f.elements.sport);
      if(!val('phone')&&!val('email')){
        return fail('Please add a WhatsApp number or an email address so we can reply.',
          f.elements.phone);
      }
      if(val('email')&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(val('email'))){
        return fail('That email address looks incomplete. Please check it.',
          f.elements.email);
      }
      if(val('qty')&&!/^\d+$/.test(val('qty'))){
        return fail('Quantity should be a number, for example 20.',f.elements.qty);
      }
      if(err)err.hidden=true;
      var parts=['Hello Sport Uniforms 360, I would like a quote.'];
      f.querySelectorAll('[data-msg]').forEach(function(el){
        if(el.value.trim()){
          parts.push(el.getAttribute('data-msg')+': '+el.value.trim());
        }
      });
      var wa=success?success.querySelector('[data-quote-wa]'):null;
      if(wa){
        wa.href=(window.SU360_WA_LINK||'https://wa.me/14067438678')
          +'?text='+encodeURIComponent(parts.join(' '));
      }
      f.hidden=true;
      if(success){
        success.hidden=false;
        success.scrollIntoView({behavior:'smooth',block:'center'});
      }
    });
    var again=success?success.querySelector('[data-quote-again]'):null;
    if(again)again.addEventListener('click',function(){
      f.reset();f.hidden=false;success.hidden=true;
      if(product&&f.elements.garment)f.elements.garment.value=product;
      f.elements.name.focus();
    });
  });
})();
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
    window.open((window.SU360_WA_LINK||'https://wa.me/14067438678')+'?text='+encodeURIComponent(parts.join(' ')),'_blank');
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

/* v31: trust strip removed from the DOM on mobile widths (Snow
   phone 2026-12-18: four empty dot pills below the hero). The data
   layer rewrites trust items with only the desktop label, which
   mobile CSS hides, leaving empty pills. DOM removal + inline
   critical CSS make it cache-proof; desktop keeps the strip with
   its text. Resize-safe: reinserted above 760px. */
(function(){
  var trustEl=document.querySelector('.trust-strip');
  if(!trustEl)return;
  var trustHome=trustEl.parentNode, trustNext=trustEl.nextSibling;
  function syncTrust(){
    if(window.innerWidth<=760){
      if(trustEl.parentNode)trustEl.parentNode.removeChild(trustEl);
    }else if(!trustEl.parentNode&&trustHome){
      trustHome.insertBefore(trustEl,trustNext);
    }
  }
  syncTrust();
  window.addEventListener('resize',syncTrust);
})();
// D6 Home hero slider: arrows, dots, swipe (native scroll) and
// auto-advance. Snow's phone check (v13): autoplay must run reliably
// on mobile. The old wiring cleared the interval on mouseenter and
// focusin; on a touch phone a tap/swipe fires those synthetic events
// with no matching mouseleave/focusout, so autoplay died permanently.
// Now: one self-rescheduling timeout chain that nothing can kill -
// interaction only pushes the next advance out briefly, hover pause
// applies only on real hover devices, keyboard focus pauses only
// while focus is visibly inside, and there is NO reduced-motion gate
// (Snow's phone reports reduced motion and the slider must still
// auto-slide). Content is visible without JS.
(function(){
  var track=document.querySelector('[data-hero-track]');
  if(!track)return;
  /* v30: phone hero has NO dots/dashes/counter/progress, removed
     from the DOM (not just CSS-hidden) so a stale cached style.css
     can never resurrect them (Snow phone 2026-12-18). Autoplay and
     swipe carry the slider; desktop keeps its controls. */
  var controlsEl=document.querySelector('.hero-controls');
  var controlsHome=controlsEl?controlsEl.parentNode:null;
  var controlsNext=controlsEl?controlsEl.nextSibling:null;
  function syncControls(){
    if(!controlsEl)return;
    if(window.innerWidth<=760){
      if(controlsEl.parentNode)controlsEl.parentNode.removeChild(controlsEl);
    }else if(!controlsEl.parentNode&&controlsHome){
      controlsHome.insertBefore(controlsEl,controlsNext);
    }
  }
  syncControls();
  window.addEventListener('resize',syncControls);
  var slideEls=[].slice.call(track.children);
  var slides=slideEls.length;
  var dots=[].slice.call(document.querySelectorAll('[data-hero-dot]'));
  var idx=0,timer=null,hoverHold=false,focusHold=false;
  var DELAY=4000;
  /* v22 D6-Home-R2-01: the progress bar is driven by the real
     advance deadline. schedule(ms) restarts it over exactly ms
     (tap/swipe/dot delays included); hover/focus/hidden holds
     freeze it where it is instead of letting it run on. */
  var bar=document.querySelector('[data-hero-progress]');
  var barDur=DELAY,barStart=0,barFrozen=0,barRaf=null;
  function barHeld(){return hoverHold||focusHold||document.hidden;}
  function barPaint(){
    barRaf=null;
    if(!bar)return;
    var elapsed=barFrozen+(barHeld()?0:Date.now()-barStart);
    var f=Math.min(1,Math.max(0,elapsed/barDur));
    bar.style.transform='scaleX('+f+')';
    if(f<1)barRaf=requestAnimationFrame(barPaint);
  }
  function barKick(){
    if(bar&&!barRaf)barRaf=requestAnimationFrame(barPaint);
  }
  function barReset(ms){
    barDur=ms;barFrozen=0;barStart=Date.now();
    if(bar)bar.style.transform='scaleX(0)';
    barKick();
  }
  function barFreeze(){
    if(!barHeld())return;
    barFrozen=Math.min(barDur,barFrozen+(Date.now()-barStart));
    barStart=Date.now();
    barKick();
  }
  function barResume(){
    barStart=Date.now();
    barKick();
  }
  function mark(){
    dots.forEach(function(d,j){d.classList.toggle('act',j===idx);});
    slideEls.forEach(function(s,j){s.classList.toggle('act-slide',j===idx);});
    var ctr=document.querySelector('[data-hero-counter]');
    if(ctr)ctr.textContent=(idx+1)+' / '+slides;
  }
  function go(i){
    idx=(i+slides)%slides;
    track.scrollTo({left:track.clientWidth*idx,behavior:'smooth'});
    mark();
  }
  function schedule(ms){
    clearTimeout(timer);
    timer=setTimeout(tick,ms||DELAY);
    barReset(ms||DELAY);
  }
  function tick(){
    if(!barHeld()){go(idx+1);schedule(DELAY);}
    else{timer=setTimeout(tick,600);}
  }
  function interact(){schedule(6500);}
  var prev=document.querySelector('[data-hero-prev]');
  var next=document.querySelector('[data-hero-next]');
  if(prev)prev.addEventListener('click',function(){go(idx-1);interact();});
  if(next)next.addEventListener('click',function(){go(idx+1);interact();});
  dots.forEach(function(d,i){d.addEventListener('click',function(){go(i);interact();});});
  var ticking=false;
  track.addEventListener('scroll',function(){
    if(ticking)return;ticking=true;
    requestAnimationFrame(function(){
      var i=Math.round(track.scrollLeft/Math.max(1,track.clientWidth));
      if(i!==idx){idx=Math.min(slides-1,Math.max(0,i));mark();}
      ticking=false;
    });
  },{passive:true});
  track.addEventListener('pointerdown',interact,{passive:true});
  track.addEventListener('touchstart',interact,{passive:true});
  track.addEventListener('touchend',function(){schedule(5500);},{passive:true});
  var hero=track.closest('.ref-hero');
  if(hero&&window.matchMedia&&
     window.matchMedia('(hover:hover) and (pointer:fine)').matches){
    hero.addEventListener('mouseenter',function(){hoverHold=true;barFreeze();});
    hero.addEventListener('mouseleave',function(){
      hoverHold=false;schedule(2500);});
  }
  if(hero){
    hero.addEventListener('focusin',function(ev){
      try{focusHold=!!(ev.target&&ev.target.matches&&
        ev.target.matches(':focus-visible'));}catch(e){focusHold=false;}
      if(focusHold)barFreeze();
    });
    hero.addEventListener('focusout',function(){
      focusHold=false;schedule(3500);});
  }
  document.addEventListener('visibilitychange',function(){
    if(document.hidden){barFreeze();}
    else{schedule(1800);}
  });
  mark();
  schedule(DELAY);
})();

// I4 sticky compact header: slim down once the page scrolls. The drawer
// is absolutely positioned under the header, so it follows the slim bar.
(function(){
  var header=document.querySelector('.home-header');
  if(!header)return;
  var ticking=false;
  var bar=document.querySelector('[data-scroll-progress]');
  function upd(){
    header.classList.toggle('compact',window.scrollY>140);
    document.body.classList.toggle('scrolled-deep',window.scrollY>900);
    var docH=document.documentElement.scrollHeight;
    document.body.classList.toggle('at-bottom',
      window.scrollY>900&&window.scrollY+window.innerHeight>=docH-10);
    if(bar){
      var max=document.documentElement.scrollHeight-window.innerHeight;
      var f=max>0?Math.min(1,Math.max(0,window.scrollY/max)):0;
      bar.style.transform='scaleX('+f+')';
    }
    ticking=false;
  }
  window.addEventListener('scroll',function(){
    if(!ticking){ticking=true;requestAnimationFrame(upd);}
  },{passive:true});
  upd();
})();

// Sample newsletter: honest local confirmation, no data leaves the page.
(function(){
  var form=document.querySelector('[data-newsletter-form]');
  if(!form)return;
  form.addEventListener('submit',function(ev){
    ev.preventDefault();
    var note=document.querySelector('[data-newsletter-note]');
    var success=document.querySelector('[data-newsletter-success]');
    form.hidden=true;
    if(note)note.hidden=true;
    if(success){success.hidden=false;success.classList.add('show');}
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
        if(main.getAttribute('src')!==(t.getAttribute('data-thumb')||'')){
          main.classList.remove('gal-swap');void main.offsetWidth;
          main.classList.add('gal-swap');
        }
        var thumbImg=t.querySelector('img');
        main.src=t.getAttribute('data-thumb')||(thumbImg?thumbImg.src:'');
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
      order.href=(window.SU360_WA_LINK||'https://wa.me/14067438678')+'?text='+encodeURIComponent(text);
      var cs=product.querySelector('[data-chosen-size]');
      var cc=product.querySelector('[data-chosen-colour]');
      if(cs)cs.textContent=chosen('[data-size-row]','data-size');
      if(cc)cc.textContent=chosen('[data-colour-row]','data-colour');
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
    function qtyPop(){qtyInput.classList.remove('qty-pop');void qtyInput.offsetWidth;
      qtyInput.classList.add('qty-pop');}
    if(minus)minus.addEventListener('click',function(){qtyInput.value=Math.max(1,(parseInt(qtyInput.value,10)||1)-1);upd();qtyPop();});
    if(plus)plus.addEventListener('click',function(){qtyInput.value=(parseInt(qtyInput.value,10)||1)+1;upd();qtyPop();});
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

/* M1: prefetch card pictures well ahead of scroll so a fast
   scroller never meets blank cards */
(function(){
  var imgs=document.querySelectorAll('.ref-card img[loading="lazy"],.sport-tile img[loading="lazy"]');
  if(!('IntersectionObserver' in window)){imgs.forEach(function(i){i.loading='eager';});return;}
  var io=new IntersectionObserver(function(es){es.forEach(function(en){
    if(en.isIntersecting){en.target.loading='eager';io.unobserve(en.target);}
  });},{rootMargin:'0px 0px 1700px 0px'});
  imgs.forEach(function(i){io.observe(i);});
})();

/* M-T4 phone expand: View All Reviews / Guides expand in place */
document.querySelectorAll('[data-expand-btn]').forEach(function(btn){
  btn.addEventListener('click',function(){
    var grid=btn.closest('section').querySelector('[data-expand-grid]');
    if(!grid)return;
    var open=grid.classList.toggle('expanded');
    btn.setAttribute('aria-expanded',open?'true':'false');
    btn.textContent=open?btn.textContent.replace('View All','Show Less')
                        :btn.textContent.replace('Show Less','View All');
  });
});


/* v28 reviews slider (Snow phone check 2026-12-18, explicit order
   overriding the earlier hero-only note for reviews): ONE single row
   sliding continuously with edge fade, unlimited loop. JS clones the
   card set once for a seamless -50% loop and sets the duration from
   the measured width for a readable pace; hover/focus/touch hold
   pauses it. No JS: the row is a normal horizontal scroll row with
   every card reachable. Never reduced-motion gated. */
(function(){
  var grid=document.querySelector('[data-reviews-slider]');
  if(!grid||grid.children.length<2)return;
  var cards=[].slice.call(grid.children);
  cards.forEach(function(c){
    var clone=c.cloneNode(true);
    clone.setAttribute('aria-hidden','true');
    clone.classList.add('review-clone');
    grid.appendChild(clone);
  });
  function pace(){
    var half=grid.scrollWidth/2;
    if(half>0)grid.style.animationDuration=Math.max(18,half/42)+'s';
  }
  grid.classList.add('reviews-sliding');
  pace();
  window.addEventListener('resize',pace);
  if(document.fonts&&document.fonts.ready)document.fonts.ready.then(pace);
  function hold(on){grid.classList.toggle('reviews-held',on);}
  grid.addEventListener('mouseenter',function(){hold(true);});
  grid.addEventListener('mouseleave',function(){hold(false);});
  grid.addEventListener('focusin',function(){hold(true);});
  grid.addEventListener('focusout',function(){hold(false);});
  grid.addEventListener('touchstart',function(){hold(true);},{passive:true});
  grid.addEventListener('touchend',function(){hold(false);},{passive:true});
  grid.addEventListener('touchcancel',function(){hold(false);},{passive:true});
})();

/* v14 entrance motion (Snow: add more animations). Progressive
   enhancement only: markup ships fully visible, JS adds a gentle
   rise as sections and cards enter view. Transform only (visible
   start, no opacity component - Chat 3 R1-02), staggered inside
   grids. Failsafe is POSITION-AWARE (Chat 3 R1-01): it only settles
   elements in or near the viewport and re-checks on an interval, so
   below-fold entrances are never spent unseen, while nothing in or
   near view can stay stuck. NO reduced-motion gate anywhere -
   Snow's phone reports reduced motion and must see every animation. */
(function(){
  var SEL='.ref-collection,.ref-why,.ref-featured,.ref-polo,.ref-reviews,'
    +'.ref-newsletter,.ref-blog,.ref-need,.trust-strip,.title-band,'
    +'.pagehead,.store-toolbar,.product-layout,.product-tabs,.related,'
    +'.why,.featured,.custom,.process,.guides,.rows,.catgrid-sec,'
    +'.sportfeat,.sizesec,.ordering,.about,.faqsec,.contact,.footer';
  var CARD='.home-grid .ref-card,.store-grid .ref-card,.review-grid .review-card,'
    +'.blog-card,.why-checks li,.trust-in p,.stepcard,.guide,.catcard,'
    +'.recent-row,.desc-gallery img,.ref-feat-thumbs img,.thumb,'
    +'.sport-tile,.about-panel,.contact-card,.side-block,.step';
  var els=[];
  document.querySelectorAll(SEL).forEach(function(el){els.push(el);});
  document.querySelectorAll(CARD).forEach(function(el,i){
    el.style.setProperty('--rv-d',((i%8)*55)+'ms');els.push(el);
  });
  if(!els.length)return;
  function settle(el){
    if(el.classList.contains('rv-in'))return;
    el.classList.add('rv-in');
    setTimeout(function(){el.classList.remove('rv','rv-pre','rv-in');
      el.style.removeProperty('--rv-d');},1100);
  }
  els.forEach(function(el){el.classList.add('rv','rv-pre');});
  /* force a frame so the pre-state paints, then release on-screen
     elements at once (visible on load, gentle rise-in) */
  requestAnimationFrame(function(){requestAnimationFrame(function(){
    var vh=window.innerHeight||800;
    els.forEach(function(el){
      var r=el.getBoundingClientRect();
      if(r.top<vh&&r.bottom>0)settle(el);
    });
  });});
  if('IntersectionObserver' in window){
    var io=new IntersectionObserver(function(entries){
      entries.forEach(function(en){
        if(en.isIntersecting){settle(en.target);io.unobserve(en.target);}
      });
    },{threshold:0,rootMargin:'0px 0px 340px 0px'});
    els.forEach(function(el){io.observe(el);});
  }
  /* position-aware failsafe: settle only in/near viewport, re-check
     on an interval; below-fold elements stay for the observer */
  function failsafe(){
    var vh=window.innerHeight||800,pending=false;
    els.forEach(function(el){
      if(!el.classList.contains('rv-pre')||el.classList.contains('rv-in'))return;
      var r=el.getBoundingClientRect();
      if(r.top<vh*1.6&&r.bottom>-vh*0.25)settle(el);else pending=true;
    });
    if(pending)setTimeout(failsafe,1200);
  }
  setTimeout(failsafe,3500);
  window.addEventListener('load',function(){
    setTimeout(function(){
      var vh=window.innerHeight||800;
      els.forEach(function(el){
        var r=el.getBoundingClientRect();
        if(r.top<vh)settle(el);
      });
    },400);
  });
})();

/* v18 gentle picture parallax on the big feature photos (desktop
   and tablet only, transform only, never reduced-motion gated).
   The image is scaled slightly so the drift never shows an edge. */
(function(){
  var imgs=document.querySelectorAll(
    '.ref-why-photo img,.ref-polo-photo img,.about-grid>img,.sf-photo img');
  if(!imgs.length)return;
  var ticking=false;
  function upd(){
    ticking=false;
    if(window.innerWidth<901){
      imgs.forEach(function(i){i.style.transform='';});
      return;
    }
    var vh=window.innerHeight||800;
    imgs.forEach(function(img){
      var r=img.parentElement.getBoundingClientRect();
      if(r.bottom<0||r.top>vh)return;
      var f=((r.top+r.height/2)-vh/2)/vh;
      var y=Math.max(-14,Math.min(14,-f*22));
      img.style.transform='scale(1.07) translateY('+y.toFixed(1)+'px)';
    });
  }
  window.addEventListener('scroll',function(){
    if(!ticking){ticking=true;requestAnimationFrame(upd);}
  },{passive:true});
  window.addEventListener('resize',upd);
  upd();
})();

