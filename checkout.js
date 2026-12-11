const uuid = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Validate browser input without trusting browser-supplied prices.
function validateCart(body) {
    if (
        !body ||
        !uuid.test(body.customerId || '') ||
        !uuid.test(body.requestId || '') ||
        !Array.isArray(body.items) ||
        body.items.length < 1 ||
        body.items.length > 20
    ) {
        throw new Error('Invalid checkout');
    }

    const ids = new Set();

    const items = body.items.map(i => {
        if (
            !i ||
            !Number.isInteger(i.productId) ||
            i.productId < 1 ||
            !Number.isInteger(i.quantity) ||
            i.quantity < 1 ||
            i.quantity > 20 ||
            ids.has(i.productId)
        ) {
            throw new Error('Invalid or duplicate cart item');
        }

        ids.add(i.productId);

        return {
            productId: i.productId,
            quantity: i.quantity
        };
    });

    return {
        customerId: body.customerId,
        requestId: body.requestId,
        items
    };
}

// Build the order using authoritative product and category data.
function snapshot(cart, products, categories) {
    const lookup = new Map(categories.map(c => [c.id, c]));

    const items = cart.items.map((i, index) => {
        const p = products[index];

        // Product-service returns snake_case fields.
        if (
            !p ||
            p.is_active !== true ||
            p.id !== i.productId ||
            !Number.isInteger(p.stock_quantity) ||
            p.stock_quantity < i.quantity ||
            !Number.isSafeInteger(p.price_cents) ||
            p.price_cents < 0 ||
            p.price_cents > 10000000
        ) {
            throw new Error('Unavailable product or quantity');
        }

        const parent = lookup.get(p.category_id);
        const child = lookup.get(p.sub_category_id);

        if (!parent || !child || child.parent_category_id !== parent.id) {
            throw new Error('Invalid category');
        }

        // Keep the outgoing order contract in camelCase for makeline-service.
        return {
            lineItemId: String(i.productId),
            productId: p.id,
            name: p.name,
            categoryId: parent.id,
            subcategoryId: child.id,
            categoryName: parent.name,
            subcategoryName: child.name,
            quantity: i.quantity,
            unitPriceCents: p.price_cents,
            lineTotalCents: p.price_cents * i.quantity
        };
    });

    return {
        id: cart.requestId,
        customerId: cart.customerId,
        status: 'pending',
        createdAt: new Date().toISOString(),
        items,
        subtotalCents: items.reduce(
            (sum, i) => sum + i.lineTotalCents,
            0
        ),
        currency: 'CAD',
        version: 1
    };
}

module.exports = { validateCart, snapshot };
