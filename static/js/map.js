(()=>{
  const crafts=window.CRAFT_DATA||[];
  const craftById=new Map(crafts.map(c=>[String(c.id),c]));
  const map=L.map('craft-map',{scrollWheelZoom:false}).setView([23.7,120.8],7);
  L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png',{maxZoom:18,attribution:'&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors'}).addTo(map);
  const select=document.getElementById('city-filter');
  const allowedCities=new Set([...select.options].map(option=>option.value));
  const storedCity=localStorage.getItem('craft-map-city');if(storedCity&&allowedCities.has(storedCity))select.value=storedCity;else if(storedCity)localStorage.removeItem('craft-map-city');
  const icon=L.icon({iconUrl:"data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='36' height='46' viewBox='0 0 36 46'%3E%3Cpath fill='%23C46D5E' stroke='white' stroke-width='2' d='M18 1C8.6 1 1 8.4 1 17.6 1 30 18 45 18 45s17-15 17-27.4C35 8.4 27.4 1 18 1z'/%3E%3Ccircle cx='18' cy='17' r='6' fill='white'/%3E%3C/svg%3E",iconSize:[36,46],iconAnchor:[18,44],popupAnchor:[0,-42]});
  const markerLayer=L.layerGroup().addTo(map),routeLayer=L.layerGroup().addTo(map),markerById=new Map();
  const drawer=document.getElementById('walk-drawer'),backdrop=document.getElementById('walk-drawer-backdrop'),savedList=document.getElementById('saved-list');
  const escapeHTML=value=>String(value??'').replace(/[&<>"']/g,char=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[char]));
  function saved(){try{const parsed=JSON.parse(localStorage.getItem('craft-walk-list')||'[]');return Array.isArray(parsed)?[...new Set(parsed.map(String).filter(id=>craftById.has(id)))]:[];}catch{return[];}}
  function writeSaved(items){localStorage.setItem('craft-walk-list',JSON.stringify(items));}
  function storedRoute(){try{const parsed=JSON.parse(localStorage.getItem('craft-walk-route')||'[]');return Array.isArray(parsed)?parsed.map(String):[];}catch{return[];}}
  function count(){document.getElementById('saved-count').textContent=saved().length;}
  function openDrawer(){drawer.classList.remove('hidden');backdrop.classList.remove('hidden');drawer.setAttribute('aria-hidden','false');document.getElementById('show-list').setAttribute('aria-expanded','true');renderSaved();document.getElementById('close-drawer').focus();}
  function closeDrawer(){drawer.classList.add('hidden');backdrop.classList.add('hidden');drawer.setAttribute('aria-hidden','true');document.getElementById('show-list').setAttribute('aria-expanded','false');document.getElementById('show-list').focus();}
  function clearRoute(){routeLayer.clearLayers();document.getElementById('route-summary').classList.add('hidden');document.getElementById('google-route').classList.add('hidden');}
  function resetRoute(){clearRoute();localStorage.removeItem('craft-walk-route');}
  function renderSaved(){
    const allItems=saved().map(id=>craftById.get(id)).filter(Boolean),items=select.value==='全部'?allItems:allItems.filter(c=>c.city===select.value);count();document.getElementById('drawer-count').textContent=items.length;
    if(!items.length){const filtered=allItems.length>0;savedList.innerHTML=filtered?`<div class="empty-list"><span>⌖</span><strong>${escapeHTML(select.value)}目前沒有已收藏據點</strong><p>調整上方縣市篩選，或先把這個縣市的據點加入清單。</p></div>`:'<div class="empty-list"><span>✳</span><strong>清單還空空的</strong><p>點選地圖上的工藝標記，再按「加入走讀清單」，把想去的地方收藏起來。</p></div>';document.getElementById('clear-list').disabled=!filtered;if(!filtered)clearRoute();return;}
    document.getElementById('clear-list').disabled=false;
    savedList.innerHTML=items.map(c=>`<article class="saved-stop"><button class="saved-stop-focus" type="button" data-focus="${escapeHTML(c.id)}"><b>${escapeHTML(c.name)}</b><span>${escapeHTML(c.city)}・${escapeHTML(c.area)}</span></button><button class="saved-stop-remove" type="button" data-remove="${escapeHTML(c.id)}" aria-label="從清單移除 ${escapeHTML(c.name)}">移除</button></article>`).join('');
  }
  function draw(){
    markerLayer.clearLayers();markerById.clear();
    crafts.filter(c=>(select.value==='全部'||c.city===select.value)&&Number.isFinite(Number(c.lat))&&Number.isFinite(Number(c.lng))).forEach(c=>{
      const marker=L.marker([Number(c.lat),Number(c.lng)],{icon}).addTo(markerLayer);markerById.set(String(c.id),marker);
      const isSaved=saved().includes(String(c.id));
      marker.bindPopup(`<div class="map-popup"><span>${escapeHTML(c.city)}・${escapeHTML(c.area)} · ${escapeHTML(c.craft)}</span><h3>${escapeHTML(c.name)}</h3><p>${escapeHTML(c.maker)}</p><p>✳ ${c.diy?'有 DIY 體驗':'可預約參觀／體驗'} · ${c.booking?'採預約制':'開放參觀'}</p><div class="popup-actions"><a href="/craft/${encodeURIComponent(c.id)}">據點詳情 ↗</a><button type="button" data-save="${escapeHTML(c.id)}">${isSaved?'已加入 ✓':'加入走讀清單 +'}</button></div></div>`);
      marker.on('popupopen',()=>{const button=document.querySelector(`[data-save="${CSS.escape(String(c.id))}"]`);if(button)button.onclick=()=>{const current=saved();writeSaved(current.includes(String(c.id))?current.filter(id=>id!==String(c.id)):[...current,String(c.id)]);resetRoute();renderSaved();draw();};});
    });
  }
  function haversineKm(a,b){const rad=value=>value*Math.PI/180,R=6371,dLat=rad(b.lat-a.lat),dLng=rad(b.lng-a.lng),x=Math.sin(dLat/2)**2+Math.cos(rad(a.lat))*Math.cos(rad(b.lat))*Math.sin(dLng/2)**2;return 2*R*Math.atan2(Math.sqrt(x),Math.sqrt(1-x));}
  function nearestNeighbor(items){const remaining=[...items],route=[remaining.shift()];while(remaining.length){let bestIndex=0,bestDistance=Infinity;remaining.forEach((candidate,index)=>{const distance=haversineKm(route.at(-1),candidate);if(distance<bestDistance){bestDistance=distance;bestIndex=index;}});route.push(remaining.splice(bestIndex,1)[0]);}return route;}
  function planRoute({restore=false}={}){
    const notice=document.getElementById('route-notice'),items=saved().map(id=>craftById.get(id)).filter(c=>c&&Number.isFinite(Number(c.lat))&&Number.isFinite(Number(c.lng)));
    if(items.length<2){resetRoute();openDrawer();notice.textContent='至少需要加入 2 個地點才能規劃路線';notice.classList.add('visible');return;}
    notice.textContent='';notice.classList.remove('visible');const savedIds=storedRoute().filter(id=>items.some(c=>String(c.id)===id));const route=restore&&savedIds.length===items.length?savedIds.map(id=>craftById.get(id)):nearestNeighbor(items);localStorage.setItem('craft-walk-route',JSON.stringify(route.map(c=>String(c.id))));const segments=route.slice(1).map((stop,index)=>haversineKm(route[index],stop)),total=segments.reduce((sum,distance)=>sum+distance,0);
    clearRoute();const points=route.map(c=>[Number(c.lat),Number(c.lng)]);L.polyline(points,{color:'#2B4C7E',weight:4,opacity:.82,dashArray:'9 7'}).addTo(routeLayer);
    route.forEach((craft,index)=>{L.marker([Number(craft.lat),Number(craft.lng)],{interactive:false,zIndexOffset:1000,icon:L.divIcon({className:'route-number-icon',html:`<span>${index+1}</span>`,iconSize:[30,30],iconAnchor:[15,15]})}).addTo(routeLayer);});
    document.getElementById('route-totals').textContent=`${route.length} 個站點 · 總距離約 ${total.toFixed(1)} km`;
    document.getElementById('route-stops').innerHTML=route.map((c,index)=>`<li><span class="route-number">${index+1}</span><div><b>${escapeHTML(c.name)}</b><small>${escapeHTML(c.city)}・${escapeHTML(c.area)}</small></div><em>${index===0?'起點':`約 ${segments[index-1].toFixed(1)} km`}</em><button type="button" class="route-focus" data-focus="${escapeHTML(c.id)}" aria-label="定位 ${escapeHTML(c.name)}">⌖</button></li>`).join('');
    document.getElementById('route-distance-detail').textContent=`站點間直線距離合計約 ${total.toFixed(1)} 公里。路線由清單中的第一個地點出發，依最近鄰順序安排。`;
    const coords=route.map(c=>`${Number(c.lat)},${Number(c.lng)}`).join('/');const google=document.getElementById('google-route');google.href=`https://www.google.com/maps/dir/${coords}/?travelmode=walking`;google.classList.remove('hidden');document.getElementById('route-summary').classList.remove('hidden');
    if(!restore){openDrawer();map.fitBounds(L.latLngBounds(points),{padding:[50,50],maxZoom:12});}
  }
  function focusCraft(id){const craft=craftById.get(String(id));if(!craft)return;if(select.value!=='全部'&&select.value!==craft.city){select.value=allowedCities.has(craft.city)?craft.city:'全部';localStorage.setItem('craft-map-city',select.value);draw();renderSaved();}const marker=markerById.get(String(id));closeDrawer();if(marker){map.flyTo(marker.getLatLng(),12,{duration:.8});marker.openPopup();}}
  document.getElementById('show-list').addEventListener('click',openDrawer);
  document.getElementById('close-drawer').addEventListener('click',closeDrawer);
  backdrop.addEventListener('click',closeDrawer);
  document.addEventListener('keydown',event=>{if(event.key==='Escape'&&!drawer.classList.contains('hidden'))closeDrawer();});
  document.getElementById('plan-route-toolbar').addEventListener('click',planRoute);
  document.getElementById('plan-route-drawer').addEventListener('click',planRoute);
  document.getElementById('clear-list').addEventListener('click',()=>{writeSaved([]);resetRoute();renderSaved();draw();});
  savedList.addEventListener('click',event=>{const remove=event.target.closest('[data-remove]'),focus=event.target.closest('[data-focus]');if(remove){writeSaved(saved().filter(id=>id!==remove.dataset.remove));resetRoute();renderSaved();draw();}else if(focus)focusCraft(focus.dataset.focus);});
  document.getElementById('route-stops').addEventListener('click',event=>{const button=event.target.closest('[data-focus]');if(button)focusCraft(button.dataset.focus);});
  select.addEventListener('change',()=>{localStorage.setItem('craft-map-city',select.value);draw();if(!drawer.classList.contains('hidden'))renderSaved();});
  window.addEventListener('storage',event=>{if(event.key==='craft-walk-list'){resetRoute();renderSaved();draw();}else if(event.key==='craft-walk-route'){clearRoute();planRoute({restore:true});}});
  draw();renderSaved();if(storedRoute().length>1)planRoute({restore:true});
})();
