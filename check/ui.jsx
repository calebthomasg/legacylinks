import React from 'react';
import {createRoot} from 'react-dom/client';
import Inventory from '../app/admin/dinglehopper/Inventory';
import Activation from '../app/admin/dinglehopper/simulator/Activation';
import Claim from '../app/profile/devices/simulator/Claim';
import Registered from '../app/profile/devices/Registered';
const params=new URLSearchParams(location.search),token=params.get('t'),unit=params.get('registration');
(async()=>createRoot(document.getElementById('root')).render(unit?<Activation unit={unit}/>:token?<Claim token={token} initial={(await window.rpc({op:'check',token})).data} email="guest@example.invalid"/>:location.pathname==='/mine'?<Registered initial={(await window.rpc({op:'mine'})).data}/>:<Inventory initial={[]}/>))()