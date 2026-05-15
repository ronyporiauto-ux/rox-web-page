document.addEventListener('DOMContentLoaded', () => {
    // Definimos las categorías y sus contenedores
    const categories = ['frases', 'imagenes', 'videos'];
    
    // Colores basados en la temática Nyan Cat para cada categoría
    const catColors = {
        'frases': '#00ccff',   // Cyan
        'imagenes': '#ffcc00', // Amarillo
        'videos': '#ff6699'    // Pink
    };

    // Estado local sincronizado con el servidor
    let data = {
        frases: [],
        imagenes: [],
        videos: []
    };

    const template = document.getElementById('item-template');

    // Función para cargar datos desde el servidor
    async function loadData() {
        try {
            const response = await fetch('/api/items');
            const items = await response.json();
            
            // Limpiar estado local
            data = { frases: [], imagenes: [], videos: [] };
            
            // Agrupar items por categoría
            items.forEach(item => {
                if (data[item.category]) {
                    // Map database fields to frontend fields
                    data[item.category].push({
                        id: item.id,
                        name: item.name,
                        count: item.count,
                        fileUrl: item.file_url
                    });
                }
            });
            
            // Renderizar todas las listas
            categories.forEach(cat => renderList(cat));
        } catch (error) {
            console.error("Error cargando datos:", error);
        }
    }

    // Función principal para renderizar una lista
    function renderList(category) {
        const container = document.getElementById(`list-${category}`);
        container.innerHTML = ''; // Limpiamos

        data[category].forEach((item, index) => {
            const clone = template.content.cloneNode(true);
            
            // Elementos del DOM clonado
            const nameEl = clone.querySelector('.item-name');
            const countEl = clone.querySelector('.item-count');
            const btnInc = clone.querySelector('.btn-inc');
            const btnDec = clone.querySelector('.btn-dec');
            const btnDel = clone.querySelector('.btn-delete');
            const thumbnailContainer = clone.querySelector('.item-thumbnail-container');

            // Asignamos valores
            nameEl.textContent = item.name;
            countEl.textContent = item.count;

            // Manejo de miniaturas si hay URL de archivo
            if (item.fileUrl) {
                thumbnailContainer.classList.remove('hidden');
                thumbnailContainer.innerHTML = ''; // Clear fallback

                if (category === 'imagenes') {
                    const img = document.createElement('img');
                    img.src = item.fileUrl;
                    img.className = 'w-full h-full object-cover';
                    thumbnailContainer.appendChild(img);
                } else if (category === 'videos') {
                    const vid = document.createElement('video');
                    vid.src = item.fileUrl;
                    vid.className = 'w-full h-full object-cover';
                    vid.muted = true;
                    clone.querySelector('.counter-item').addEventListener('mouseenter', () => vid.play().catch(e=>e));
                    clone.querySelector('.counter-item').addEventListener('mouseleave', () => {vid.pause(); vid.currentTime=0;});
                    thumbnailContainer.appendChild(vid);
                }
            }

            // Event Listeners
            btnInc.addEventListener('click', () => updateCount(category, index, 1));
            btnDec.addEventListener('click', () => updateCount(category, index, -1));
            btnDel.addEventListener('click', () => removeItem(category, index));

            container.appendChild(clone);
        });
    }

    // Inicializar carga de datos
    loadData();

    // Función para actualizar conteo en el servidor
    async function updateCount(category, index, change) {
        const item = data[category][index];
        if (item.count + change < 0) return;
        
        try {
            const response = await fetch(`/api/items/${item.id}`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ change: change })
            });
            const updatedItem = await response.json();
            
            // Actualizar estado local
            item.count = updatedItem.count;
            
            // Animación y actualización visual
            const container = document.getElementById(`list-${category}`);
            const countEls = container.querySelectorAll('.item-count');
            const targetEl = countEls[index];
            
            targetEl.style.transform = 'scale(1.5)';
            targetEl.style.color = change > 0 ? catColors[category] : '#9ca3af'; 
            
            setTimeout(() => {
                targetEl.textContent = item.count;
                targetEl.style.transform = 'scale(1)';
                targetEl.style.color = 'white';
            }, 150);
        } catch (error) {
            console.error("Error actualizando conteo:", error);
        }
    }

    // Función para añadir nuevo elemento al servidor
    async function addItem(category, name, fileUrl = null) {
        try {
            const response = await fetch('/api/items', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    category: category,
                    name: name,
                    fileUrl: fileUrl
                })
            });
            const newItem = await response.json();
            
            // Añadir al estado local al principio (unshift)
            data[category].unshift({
                id: newItem.id,
                name: newItem.name,
                count: newItem.count,
                fileUrl: newItem.file_url
            });
            
            renderList(category);
        } catch (error) {
            console.error("Error añadiendo item:", error);
        }
    }

    // Función para eliminar elemento del servidor
    async function removeItem(category, index) {
        const item = data[category][index];
        if (confirm(`¿Seguro que quieres eliminar este elemento?`)) {
            try {
                await fetch(`/api/items/${item.id}`, {
                    method: 'DELETE'
                });
                
                // Eliminar del estado local
                data[category].splice(index, 1);
                renderList(category);
            } catch (error) {
                console.error("Error eliminando item:", error);
            }
        }
    }

    // Manejar selección de archivos para mostrar nombre
    ['imagenes', 'videos'].forEach(cat => {
        const fileInput = document.getElementById(`file-${cat}`);
        const filenameDisplay = document.getElementById(`filename-${cat}`);
        if(fileInput && filenameDisplay) {
            fileInput.addEventListener('change', (e) => {
                if (e.target.files.length > 0) {
                    filenameDisplay.textContent = 'Archivo seleccionado: ' + e.target.files[0].name;
                    filenameDisplay.classList.remove('hidden');
                } else {
                    filenameDisplay.classList.add('hidden');
                }
            });
        }
    });

    // Event Listeners para los formularios
    categories.forEach(cat => {
        const form = document.getElementById(`form-${cat}`);
        const input = document.getElementById(`input-${cat}`);
        const fileInput = document.getElementById(`file-${cat}`);
        const filenameDisplay = document.getElementById(`filename-${cat}`);

        form.addEventListener('submit', async (e) => {
            e.preventDefault();
            
            let val = input.value.trim();
            let file = fileInput ? fileInput.files[0] : null;

            if (!val && file) val = file.name;
            if (!val && !file) return;

            if (file) {
                const submitBtn = form.querySelector('button[type="submit"]');
                submitBtn.disabled = true;
                submitBtn.innerHTML = '<i class="ph-bold ph-spinner animate-spin"></i>';

                const formData = new FormData();
                formData.append('file', file);
                formData.append('category', cat);

                try {
                    const response = await fetch('/upload', {
                        method: 'POST',
                        body: formData
                    });
                    const result = await response.json();
                    
                    if (result.url) {
                        await addItem(cat, val, result.url);
                    } else {
                        alert("Error al subir: " + (result.error || "Desconocido"));
                    }
                } catch (error) {
                    console.error("Error subiendo archivo:", error);
                    alert("Error subiendo el archivo al servidor.");
                } finally {
                    submitBtn.disabled = false;
                    submitBtn.innerHTML = '<i class="ph-bold ph-plus"></i>';
                    if(fileInput) fileInput.value = '';
                    if(filenameDisplay) filenameDisplay.classList.add('hidden');
                    input.value = '';
                }
            } else {
                // Solo texto
                if (data[cat].some(i => i.name.toLowerCase() === val.toLowerCase())) {
                    alert('Ya existe un elemento con este nombre.');
                    return;
                }
                await addItem(cat, val);
                input.value = '';
            }
        });
    });
});
