let scanner;
let flashOn = false;
let historyList = document.getElementById("historyList");

let currentZoom = 1;
const maxZoom = 8;
let zoomSupported = false;
let videoTrack = null;
let autoZoomTimer = null;
let lastScanTime = 0;
let isAutoZooming = false;

const zoomSlider = document.getElementById('zoomSlider');
const zoomValue = document.getElementById('zoomValue');
const zoomControl = document.getElementById('zoomControl');

function getVideoTrack() {
  const videoEl = document.querySelector('#reader video');
  return videoEl ? videoEl.srcObject.getTracks()[0] : null;
}

async function updateZoom(newZoom) {
  console.log('Manual zoom requested:', newZoom);
  const track = getVideoTrack();
  if (!track) {
    console.log('No video track found');
    return;
  }
  try {
    const caps = track.getCapabilities();
    console.log('Zoom caps:', caps.zoom);
    if (!caps.zoom || caps.zoom.max <= 1) {
      console.log('Zoom not supported');
      return;
    }
    const maxAvailableZoom = caps.zoom.max || maxZoom;
    newZoom = Math.min(newZoom, maxAvailableZoom);
    newZoom = Math.max(caps.zoom.min || 1, newZoom);
    
    // Try simple first
    await track.applyConstraints({ zoom: newZoom });
    // Fallback advanced
  } catch (e1) {
    try {
      await track.applyConstraints({ advanced: [{ zoom: newZoom }] });
    } catch (e2) {
      console.error('Zoom failed:', e2);
      return;
    }
  }
  currentZoom = newZoom;
  zoomValue.textContent = `${newZoom.toFixed(1)}x`;
  zoomSlider.value = newZoom;
  console.log('Zoom applied:', newZoom);
}

async function resetZoom() {
  console.log('Resetting zoom');
  await updateZoom(1);
  if (autoZoomTimer) {
    clearInterval(autoZoomTimer);
    autoZoomTimer = null;
  }
  isAutoZooming = false;
}

function startScanner() {
  resetZoom();
  lastScanTime = Date.now();
  
  document.getElementById("reader").style.display = "block";
  document.getElementById("resultCard").style.display = "none";
  zoomControl.style.display = "block";
  
  scanner = new Html5Qrcode("reader");

  scanner.start(
    { facingMode: "environment" },
    { fps: 10, qrbox: 250 },
    onScanSuccess,
    onScanError
  ).then(() => {
    setTimeout(() => {
      const track = getVideoTrack();
      if (track) {
        const caps = track.getCapabilities();
        zoomSupported = caps.zoom && caps.zoom.min < caps.zoom.max;
        if (!zoomSupported) {
          zoomControl.style.display = 'none';
          console.log('Hardware zoom not supported - capabilities:', caps.zoom);
        } else {
          console.log('Zoom supported - caps:', caps.zoom);
        }
      } else {
        console.log('No track after start');
      }
    }, 1000);
  }).catch(err => console.error('Scanner start failed:', err));
}

function stopScanner() {
  if (autoZoomTimer) {
    clearInterval(autoZoomTimer);
    autoZoomTimer = null;
  }
  isAutoZooming = false;
  resetZoom();
  if (scanner) scanner.stop();
}

function onScanSuccess(decodedText) {
  lastScanTime = Date.now();

  // vibration (mobile)
  if (navigator.vibrate) navigator.vibrate(200);

  // beep sound
  new Audio("https://www.soundjay.com/buttons/sounds/button-3.mp3").play();

  // show result nicely
  document.getElementById("resultCard").style.display="block";
  document.getElementById("result").innerHTML =
    decodedText.replace(/\n/g,"<br>");

  // add to history
  let li = document.createElement("li");
  li.innerText = decodedText;
  historyList.prepend(li);
  
  // Stop scanner and hide reader after successful scan
  stopScanner();
  document.getElementById('reader').style.display = 'none';
}

function onScanError(err) {
  const now = Date.now();
  // Auto-zoom: trigger after 2s no scan, step every 800ms
  if (scanner && zoomSupported && (now - lastScanTime > 2000) && !isAutoZooming) {
    console.log('Starting auto-zoom');
    isAutoZooming = true;
    autoZoomTimer = setInterval(async () => {
      if (currentZoom < maxZoom && isAutoZooming) {
        console.log('Auto-zoom step:', currentZoom + 0.5);
        await updateZoom(currentZoom + 0.5);
      } else {
        console.log('Auto-zoom maxed or stopped');
        clearInterval(autoZoomTimer);
        autoZoomTimer = null;
        isAutoZooming = false;
      }
    }, 800);
  }
}

// flashlight toggle
document.getElementById("flashBtn").onclick = async ()=>{
  if (!scanner) return;
  try {
    flashOn = !flashOn;
    await scanner.applyVideoConstraints({
      advanced: [{ torch: flashOn }]
    });
  } catch(e) {
    alert("Flash not supported on this device");
  }
};

// manual zoom slider
zoomSlider.oninput = (e) => {
  updateZoom(parseFloat(e.target.value));
};

// buttons
document.getElementById("startBtn").onclick = startScanner;

document.getElementById("clearBtn").onclick = ()=>{
  historyList.innerHTML = "";
};

