// Konfigurasi DOM
const step1 = document.getElementById('step-1');
const step2 = document.getElementById('step-2');
const webcam = document.getElementById('webcam');
const captureBtn = document.getElementById('capture-btn');
const flipBtn = document.getElementById('flip-btn');
const countdownEl = document.getElementById('countdown');
const poseCounterEl = document.getElementById('pose-counter');
const canvas = document.getElementById('photo-strip');
const downloadBtn = document.getElementById('download-btn');
const poseOverlay = document.getElementById('pose-overlay');
const retakeSection = document.getElementById('retake-section');

// ==========================================
// DATABASE OVERLAY DINAMIS
// Ganti nama file sesuai aset PNG overlay kamu
// ==========================================
const overlaysData = {
    'tema1': [
        'img/overlayV1-pose1.png', 
        'img/overlayV1-pose2.png', 
        'img/overlayV1-pose3.png', 
        'img/overlayV1-pose4.png'
    ],
    'tema2': [
        'img/overlayV2-pose1.png', 
        'img/overlayV2-pose2.png', 
        'img/overlayV2-pose3.png', 
        'img/overlayV2-pose4.png'
    ]
};

// Variabel State
let selectedTemplateObj = new Image();
let currentOverlays = []; // Menyimpan overlay sesuai tema yg dipilih
let currentPose = 0;
const maxPoses = 4;
let stream = null;
let isFlipped = true;

// State khusus buat Retake
let isRetaking = false; 
let retakeIndex = -1;

// Ukuran & Koordinat
const templateWidth = 600;
const templateHeight = 1800;
const slotCoordinates = [
    { x: 44, y: 95, w: 512, h: 410 },   
    { x: 44, y: 515, w: 512, h: 410 },  
    { x: 44, y: 935, w: 512, h: 410 },  
    { x: 44, y: 1355, w: 512, h: 410 }  
];

// 1. Fungsi Saat Frame Dipilih
async function selectFrame(templateSrc, themeId) {
    currentOverlays = overlaysData[themeId]; // Tarik overlay sesuai tema
    
    selectedTemplateObj.src = templateSrc;
    selectedTemplateObj.onload = () => {
        canvas.width = templateWidth;
        canvas.height = templateHeight;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(selectedTemplateObj, 0, 0, canvas.width, canvas.height);
    };

    poseOverlay.src = currentOverlays[0];
    poseOverlay.style.display = 'block';

    step1.style.display = 'none';
    step2.style.display = 'flex';

    await startCamera();
}

// 2. Fungsi Kamera
async function startCamera() {
    try {
        stream = await navigator.mediaDevices.getUserMedia({ video: { aspectRatio: 4/3, facingMode: "user" }, audio: false });
        webcam.srcObject = stream;
        updateCameraFlip();
    } catch (err) {
        alert("Gagal mengakses kamera!");
    }
}

flipBtn.addEventListener('click', () => { isFlipped = !isFlipped; updateCameraFlip(); });
function updateCameraFlip() { webcam.style.transform = isFlipped ? 'scaleX(-1)' : 'scaleX(1)'; }

// 3. Tombol Jepret & Countdown
captureBtn.addEventListener('click', () => {
    captureBtn.disabled = true;
    flipBtn.disabled = true;
    let count = 3;
    countdownEl.style.display = 'block';
    countdownEl.textContent = count;

    const timer = setInterval(() => {
        count--;
        if (count > 0) {
            countdownEl.textContent = count;
        } else {
            clearInterval(timer);
            countdownEl.style.display = 'none';
            snapPhoto();
        }
    }, 1000);
});

//  Proses Eksekusi Jepretan (FIXED: Hasil tidak gepeng)
function snapPhoto() {
    const ctx = canvas.getContext('2d');
    const activePose = isRetaking ? retakeIndex : currentPose;
    const slot = slotCoordinates[activePose];

    // Buat canvas sementara untuk proses cropping
    const tempCanvas = document.createElement('canvas');
    tempCanvas.width = slot.w;
    tempCanvas.height = slot.h;
    const tempCtx = tempCanvas.getContext('2d');

    // -- LOGIKA MATH BIAR GAK GEPENG (Cover) --
    const video = webcam;
    const vRatio = video.videoWidth / video.videoHeight;
    const sRatio = slot.w / slot.h;
    
    let drawWidth, drawHeight, offsetX, offsetY;

    // Hitung dimensi crop biar kayak 'object-fit: cover'
    if (vRatio > sRatio) {
        drawWidth = slot.h * vRatio;
        drawHeight = slot.h;
        offsetX = (slot.w - drawWidth) / 2;
        offsetY = 0;
    } else {
        drawWidth = slot.w;
        drawHeight = slot.w / vRatio;
        offsetX = 0;
        offsetY = (slot.h - drawHeight) / 2;
    }

    // -- EKSEKUSI GAMBAR --
    tempCtx.save(); // Simpan state
    
    // Flip kalau perlu
    if (isFlipped) {
        tempCtx.translate(tempCanvas.width, 0);
        tempCtx.scale(-1, 1);
    }

    // Gambar ke canvas sementara dengan perhitungan cover tadi
    tempCtx.drawImage(video, offsetX, offsetY, drawWidth, drawHeight);
    tempCtx.restore(); // Balikin state

    // Pindahkan ke canvas utama (hasil akhir)
    ctx.drawImage(tempCanvas, slot.x, slot.y, slot.w, slot.h);

    // Timpa lagi dengan template biar bingkainya ada di paling atas
    ctx.drawImage(selectedTemplateObj, 0, 0, canvas.width, canvas.height);

    // --- (Sisanya sama seperti kode sebelumnya) ---
    if (isRetaking) {
        isRetaking = false;
        retakeIndex = -1;
        finishSession();
    } else {
        currentPose++;
        if (currentPose < maxPoses) {
            poseCounterEl.textContent = currentPose + 1;
            captureBtn.disabled = false;
            flipBtn.disabled = false;
            poseOverlay.src = currentOverlays[currentPose];
        } else {
            finishSession();
        }
    }
}

// 5. Fungsi Wrap Up (Munculin UI Selesai & Download)
function finishSession() {
    poseCounterEl.textContent = "Selesai!";
    
    // Matikan/Sembunyikan Kamera UI
    captureBtn.style.display = "none";
    flipBtn.style.display = "none";
    poseOverlay.style.display = "none";
    webcam.style.display = 'none';
    
    if (stream) { stream.getTracks().forEach(track => track.stop()); stream = null; }

    // Tampilkan Hasil & Tombol Retake
    downloadBtn.href = canvas.toDataURL('image/png');
    downloadBtn.style.display = 'block';
    retakeSection.style.display = 'block';
}

// 6. Fungsi Setup Retake
async function prepareRetake(index) {
    isRetaking = true;
    retakeIndex = index;

    // Sembunyikan UI Download & Retake
    downloadBtn.style.display = 'none';
    retakeSection.style.display = 'none';

    // Nyalakan ulang UI Kamera
    webcam.style.display = 'block';
    captureBtn.style.display = 'block';
    captureBtn.disabled = false;
    flipBtn.style.display = 'block';
    flipBtn.disabled = false;

    poseCounterEl.textContent = `${index + 1} (Retake)`;
    captureBtn.textContent = `Retake Pose ${index + 1}`;
    
    poseOverlay.src = currentOverlays[index]; // Munculin panduan pose yg sesuai
    poseOverlay.style.display = 'block';

    if (!stream) await startCamera();
}