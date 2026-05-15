import os
import psycopg2
import cloudinary
import cloudinary.uploader
from psycopg2.extras import RealDictCursor
from flask import Flask, render_template, request, jsonify
from werkzeug.utils import secure_filename
from dotenv import load_dotenv

# Cargar variables de entorno desde .env
load_dotenv()

app = Flask(__name__)

# Configuración de límites y rutas
app.config['MAX_CONTENT_LENGTH'] = 100 * 1024 * 1024  # 100MB límite

# Configuración de Cloudinary
cloudinary.config( 
  cloud_name = os.getenv("CLOUDINARY_CLOUD_NAME"), 
  api_key = os.getenv("CLOUDINARY_API_KEY"), 
  api_secret = os.getenv("CLOUDINARY_API_SECRET"),
  secure = True
)

# NeonDB connection string (Usa variable de entorno o el valor por defecto)
DATABASE_URL = os.getenv("DATABASE_URL", "postgresql://neondb_owner:npg_okUfAe9iN0GC@ep-withered-queen-apk5w35d.c-7.us-east-1.aws.neon.tech/neondb?sslmode=require")

def get_db_connection():
    conn = psycopg2.connect(DATABASE_URL)
    return conn

def init_db():
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute('''
            CREATE TABLE IF NOT EXISTS items (
                id SERIAL PRIMARY KEY,
                category VARCHAR(20) NOT NULL,
                name TEXT NOT NULL,
                count INTEGER DEFAULT 0,
                file_url TEXT,
                created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
            );
        ''')
        conn.commit()
        cur.close()
        conn.close()
        print("Base de datos inicializada correctamente.")
    except Exception as e:
        print(f"Error inicializando la base de datos: {e}")

# Inicializar DB al arrancar
init_db()

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/items', methods=['GET'])
def get_items():
    try:
        conn = get_db_connection()
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute('SELECT * FROM items ORDER BY created_at DESC')
        items = cur.fetchall()
        cur.close()
        conn.close()
        return jsonify(items)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/items', methods=['POST'])
def add_item():
    data = request.json
    category = data.get('category')
    name = data.get('name')
    file_url = data.get('fileUrl')
    
    if not category or not name:
        return jsonify({'error': 'Missing category or name'}), 400
        
    try:
        conn = get_db_connection()
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute(
            'INSERT INTO items (category, name, file_url) VALUES (%s, %s, %s) RETURNING *',
            (category, name, file_url)
        )
        new_item = cur.fetchone()
        conn.commit()
        cur.close()
        conn.close()
        return jsonify(new_item)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/items/<int:item_id>', methods=['PATCH'])
def update_item(item_id):
    data = request.json
    count_change = data.get('change', 0)
    
    try:
        conn = get_db_connection()
        cur = conn.cursor(cursor_factory=RealDictCursor)
        cur.execute(
            'UPDATE items SET count = GREATEST(0, count + %s) WHERE id = %s RETURNING *',
            (count_change, item_id)
        )
        updated_item = cur.fetchone()
        conn.commit()
        cur.close()
        conn.close()
        
        if not updated_item:
            return jsonify({'error': 'Item not found'}), 404
            
        return jsonify(updated_item)
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/api/items/<int:item_id>', methods=['DELETE'])
def delete_item(item_id):
    try:
        conn = get_db_connection()
        cur = conn.cursor()
        cur.execute('DELETE FROM items WHERE id = %s', (item_id,))
        conn.commit()
        cur.close()
        conn.close()
        return jsonify({'message': 'Item deleted'})
    except Exception as e:
        return jsonify({'error': str(e)}), 500

@app.route('/upload', methods=['POST'])
def upload_file():
    if 'file' not in request.files:
        return jsonify({'error': 'No file part'}), 400
    file = request.files['file']
    category = request.form.get('category', '')

    if file.filename == '':
        return jsonify({'error': 'No selected file'}), 400
        
    if file and category in ['imagenes', 'videos']:
        try:
            # Subir a Cloudinary
            # auto detecta si es imagen o video
            upload_result = cloudinary.uploader.upload(
                file, 
                resource_type = "auto",
                folder = f"rox_sarcasm/{category}"
            )
            return jsonify({'url': upload_result['secure_url']})
        except Exception as e:
            print(f"Error subiendo a Cloudinary: {e}")
            return jsonify({'error': str(e)}), 500
        
    return jsonify({'error': 'Invalid category or file'}), 400

if __name__ == '__main__':
    app.run(debug=True)
