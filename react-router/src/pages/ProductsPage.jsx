import { useEffect, useState } from "react";
import { Link } from "react-router";

function ProductsPage() {
    //  salvo l'array completo dei prodotti restituito dall'API
    const [products, setProducts] = useState([]);
    // Stato booleano per gestire il caricamento iniziale
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        // La richiesta  restituisce tutti i prodotti
        fetch("https://fakestoreapi.com/products")
            .then((response) => response.json())
            .then((data) => {
                // Salva l'intero array nello state e termina il caricamento
                setProducts(data);
                setLoading(false);
            });
    }, []); // Array vuoto: esegue la fetch una sola volta al montaggio

    return (
        <section>
            <h1>Prodotti</h1>

            {/* Stato intermedio di caricamento */}
            {loading ? (
                <p>Caricamento...</p>
            ) : (
                <div className="products-grid">
                    {/* Itera su tutti gli elementi restituiti dall'API */}
                    {products.map((product) => (
                        <article key={product.id} className="product-card">
                            <Link to={`/prodotti/${product.id}`} className="product-link">
                                <img src={product.image} alt={product.title} />
                                <h2>{product.title}</h2>
                                <p>{product.price} €</p>
                                {/*                           Vedi dettaglio */}
                            </Link>
                        </article>
                    ))}
                </div>
            )}
        </section>
    );
}

export default ProductsPage;