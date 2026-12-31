"use client";
import { useEffect, useState, useRef } from "react";
import {
  Search,
  Check,
  Plus,
  Eye,
  EyeOff,
  ImagePlus,
  Package,
  Store,
  PanelsTopLeft,
  Pencil,
  Trash2,
  ChevronDown,
  Layers,
  MessagesSquare,
  HandHeart,
} from "lucide-react";
import { Logo, Modal, Select, IconButton, request } from "./UI";
import {
  uploadMedia,
  preparePhoto,
  prepareFilm,
  discardUnused,
} from "../lib/browser.mjs";
import { ReviewDesk } from "./Reviews";
import {
  serviceTarget,
  defaultStore,
  formatPrice,
  searchProducts,
  pageSlice,
  productPageSize,
} from "../lib/store.mjs";
const sections = [
  ["Products", Package, "Manage your catalogue and stock."],
  ["Categories", Layers, "Create shop filters and assign them to products."],
  [
    "Services",
    HandHeart,
    "Edit the services, videos and flyer on the homepage.",
  ],
  [
    "Reviews",
    MessagesSquare,
    "Publish new reviews automatically, or approve them first.",
  ],
  ["Homepage", PanelsTopLeft, "Edit banners, links and featured products."],
  [
    "Store details",
    Store,
    "Update your branding, contact details and store information.",
  ],
];
const editHeaders = { "x-julz-edit": "1" };
function flashText(date) {
  return new Intl.DateTimeFormat("en-NG", {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: "Africa/Lagos",
  }).format(new Date(date));
}
export default function Admin({ onLogout }) {
  const [data, set] = useState(null),
    [error, err] = useState(""),
    [busy, setBusy] = useState(false),
    [feedback, tell] = useState("");
  const [screen, change] = useState(0),
    [draft, edit] = useState(null),
    [modal, pick] = useState(null),
    [denied, lock] = useState(false);
  const [uploads, upload] = useState(0);
  const uploading = (n) => upload((c) => c + n);
  const dirty = !!(
    draft &&
    data &&
    JSON.stringify(draft) !== JSON.stringify(data.content)
  );
  const disabled = busy || uploads > 0;
  async function load() {
    err("");
    lock(false);
    try {
      const r = await request("/api/admin");
      set(r);
      edit(r.content);
    } catch (e) {
      err(e.message);
      lock(e.status === 403);
    }
  }
  useEffect(() => {
    load();
  }, []);
  useEffect(() => {
    if (!feedback) return;
    const t = setTimeout(() => tell(""), 3400);
    return () => clearTimeout(t);
  }, [feedback]);
  useEffect(() => {
    if (!(dirty || modal)) return;
    const warn = (e) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty, modal]);
  function go(i) {
    if (screen === i || disabled) return;
    if (dirty && !confirm("Discard changes to this section?")) return;
    discardUnused(request, data.content);
    edit(data.content);
    err("");
    change(i);
    window.scrollTo({ top: 0, behavior: "instant" });
  }
  async function save(content, message = "Changes saved") {
    if (disabled) return;
    err("");
    setBusy(true);
    try {
      const r = await request("/api/admin", {
        method: "PUT",
        headers: { ...editHeaders, "Content-Type": "application/json" },
        body: JSON.stringify({ content, revision: data.revision }),
      });
      set(r);
      edit(r.content);
      pick(null);
      tell(message);
      discardUnused(request, r.content);
    } catch (e) {
      err(e.message);
    } finally {
      setBusy(false);
    }
  }
  if (!draft)
    return (
      <main className="admin-wait">
        <Logo shop={defaultStore.shop} />
        {denied ? (
          <>
            <h1>Owner access required</h1>
            <p>
              Use the shop owner’s confirmed email account to open this
              dashboard.
            </p>
            <button className="btn" onClick={onLogout}>
              Sign out
            </button>
            <a href="/" className="underline">
              Back to the store
            </a>
          </>
        ) : error ? (
          <>
            <p role="alert">{error}</p>
            <button className="btn" onClick={load}>
              Try again
            </button>
          </>
        ) : (
          <p>Opening the dashboard…</p>
        )}
      </main>
    );
  const { shop, products, categories, banners, services } = draft;
  const original = products.find((p) => p.id === modal?.id);
  function open(item) {
    err("");
    pick(item);
  }
  function updateShop(key, v) {
    edit((d) => ({ ...d, shop: { ...d.shop, [key]: v } }));
  }
  function updateList(key, i, field, value) {
    edit((d) => ({
      ...d,
      [key]: d[key].map((r, n) => (n === i ? { ...r, [field]: value } : r)),
    }));
  }
  function saveProduct(p) {
    const rows = original
      ? products.map((item) => (p.id === item.id ? p : item))
      : [p, ...products];
    save(
      { ...draft, products: rows },
      original ? "Product updated" : "Product added",
    );
  }
  function newProduct() {
    open({
      id: crypto.randomUUID(),
      name: "",
      description: "",
      price: null,
      categories: [categories[0].id],
      size: "",
      image: "",
      inStock: null,
      published: true,
      sample: false,
      featured: false,
    });
  }
  const buttonLabel = busy
    ? "Saving…"
    : uploads
      ? "Uploading…"
      : "Save changes";
  return (
    <main className="admin">
      <aside className="sidebar">
        <div className="side-title">
          <Logo shop={data.content.shop} />
          <a className="mobile-view underline" href="/" target="_blank">
            View store
          </a>
        </div>
        <nav aria-label="Dashboard">
          {sections.map(([title, Icon], i) => (
            <button
              key={title}
              onClick={() => go(i)}
              aria-current={screen === i ? "page" : undefined}
            >
              <Icon size={19} />
              {title}
            </button>
          ))}
        </nav>
        <a className="view-link" href="/" target="_blank">
          <Eye size={19} />
          View store
        </a>
        <button
          className="underline exit-owner"
          disabled={disabled}
          onClick={() => {
            if (
              !(dirty || modal) ||
              confirm("Discard unsaved changes and sign out?")
            )
              onLogout();
          }}
        >
          Sign out
        </button>
      </aside>
      <div className="workspace">
        <section className="admin-head">
          <div>
            <h1>{sections[screen][0]}</h1>
            <p>{sections[screen][2]}</p>
          </div>
          {screen === 0 ? (
            <button className="btn" disabled={disabled} onClick={newProduct}>
              <Plus size={18} />
              Add product
            </button>
          ) : screen === 3 ? (
            <a
              className="outline"
              href="/review/"
              target="_blank"
              rel="noreferrer"
            >
              View reviews
            </a>
          ) : (
            <div className="save-actions">
              {dirty && (
                <button
                  className="underline"
                  disabled={disabled}
                  onClick={() => {
                    edit(data.content);
                    err("");
                  }}
                >
                  Discard
                </button>
              )}
              <button
                type="submit"
                form="content-form"
                className="btn"
                disabled={disabled || !dirty}
              >
                {buttonLabel}
              </button>
            </div>
          )}
        </section>
        {data.readOnly && (
          <p className="setup-note" role="status">
            Read-only preview. Changes and reviews are paused until the transfer
            is verified.
          </p>
        )}
        {error && !modal && <Alert message={error} />}
        {screen === 0 ? (
          <Inventory
            {...{ categories, products, shop, open, disabled, save, draft }}
          />
        ) : screen === 3 ? (
          <ReviewDesk {...{ draft, disabled, save, tell }} />
        ) : (
          <form
            id="content-form"
            onSubmit={(e) => {
              e.preventDefault();
              save(draft);
            }}
          >
            {screen === 1 ? (
              <CategoryEditor {...{ draft, edit, disabled, updateList }} />
            ) : screen === 2 ? (
              <ServiceEditor
                {...{
                  draft,
                  edit,
                  disabled,
                  shop,
                  services,
                  uploading,
                  updateShop,
                  updateList,
                }}
              />
            ) : screen === 4 ? (
              <Homepage
                {...{
                  banners,
                  categories,
                  services,
                  uploading,
                  shop,
                  updateShop,
                  updateList,
                }}
              />
            ) : (
              <ShopForm {...{ shop, uploading, updateShop }} />
            )}
            <div className="form-end">
              <button className="btn" disabled={disabled || !dirty}>
                {buttonLabel}
              </button>
            </div>
          </form>
        )}
        <div className="admin-foot">
          <span>
            {data.updated_at
              ? "Last saved " + flashText(data.updated_at)
              : "Julz catalogue"}
          </span>
          <span>{data.provider} storage</span>
        </div>
      </div>
      {modal && (
        <ProductEditor
          initial={modal}
          {...{
            categories,
            original,
            disabled,
            uploading,
            error,
            saveProduct,
            busy,
            uploads,
          }}
          cancel={() => {
            pick(null);
            err("");
            discardUnused(request, data.content, draft);
          }}
          remove={() =>
            save(
              { ...draft, products: products.filter((p) => p.id !== modal.id) },
              "Product deleted",
            )
          }
        />
      )}
      {feedback && (
        <div role="status" className="toast">
          <Check size={18} />
          {feedback}
        </div>
      )}
    </main>
  );
}
function Alert({ message }) {
  return (
    <p className="alert" role="alert">
      {message}{" "}
      {message.includes("Reload") && (
        <button
          type="button"
          className="underline"
          onClick={() => location.reload()}
        >
          Reload
        </button>
      )}
    </p>
  );
}
function Inventory({
  categories,
  products,
  shop,
  open,
  disabled,
  save,
  draft,
}) {
  const [search, setQuery] = useState(""),
    [cat, setCat] = useState("all"),
    [status, state] = useState("all"),
    [page, setPage] = useState(0),
    [size, setSize] = useState(productPageSize);
  const items = searchProducts(products, search, categories).filter(
    (p) =>
      (cat === "all" || p.categories.includes(cat)) &&
      (status === "all" ||
        (status === "hidden" && !p.published) ||
        (status === "unknown" && p.inStock === null) ||
        (status === "out" && p.inStock === false) ||
        (status === "available" && p.inStock) ||
        (status === "sample" && p.sample)),
  );
  const shown = pageSlice(items, page, size);
  useEffect(() => setPage(0), [search, cat, status, size]);
  const sampleCount = products.filter((p) => p.sample).length;
  function visibility() {
    const next = !shop.showSamples;
    save(
      { ...draft, shop: { ...shop, showSamples: next } },
      next ? "Sample products visible" : "Samples hidden from the store",
    );
  }
  function setStock(p, v) {
    save(
      {
        ...draft,
        products: products.map((r) =>
          r.id === p.id ? { ...r, inStock: v } : r,
        ),
      },
      "Stock status saved",
    );
  }
  return (
    <>
      {sampleCount > 0 && (
        <div className="sample-banner">
          <div>
            <strong>
              {shop.showSamples
                ? "Sample collection is visible"
                : "Sample collection is hidden"}
            </strong>
            <p>
              {sampleCount} examples with illustrative photos, prices and stock.
              Edit one to make it a real listing or hide all samples.
            </p>
          </div>
          <button className="outline" onClick={visibility} disabled={disabled}>
            {shop.showSamples ? <EyeOff size={16} /> : <Eye size={16} />}
            {shop.showSamples ? "Hide samples" : "Show samples"}
          </button>
        </div>
      )}
      <div className="inventory-tools">
        <label className="inline-search">
          <Search size={18} />
          <input
            type="search"
            placeholder="Search products"
            aria-label="Search products"
            value={search}
            onChange={(e) => {
              setQuery(e.target.value);
              setPage(0);
            }}
          />
        </label>
        <Select
          aria-label="Filter by category"
          value={cat}
          onChange={(e) => {
            setCat(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">All categories</option>
          {categories.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name}
            </option>
          ))}
        </Select>
        <Select
          aria-label="Filter by stock"
          value={status}
          onChange={(e) => {
            state(e.target.value);
            setPage(0);
          }}
        >
          <option value="all">All statuses</option>
          <option value="available">In stock</option>
          <option value="unknown">Check stock</option>
          <option value="out">Out of stock</option>
          <option value="hidden">Drafts</option>
          <option value="sample">Samples</option>
        </Select>
      </div>
      <section className="stock-list">
        <div className="stock-row colnames">
          <span>Product ({items.length})</span>
          <span>Category</span>
          <span>Price</span>
          <span>Stock</span>
          <span>Edit</span>
        </div>
        {shown.rows.map((p) => (
          <div className="stock-row" key={p.id}>
            <button
              className="admin-prod"
              onClick={() => open(p)}
              disabled={disabled}
            >
              <img src={p.image} alt="" />
              <span>
                {p.name}
                <small>
                  {[
                    p.size,
                    p.sample ? "Sample" : "",
                    !p.published
                      ? "Draft"
                      : p.sample && !shop.showSamples
                        ? "Hidden"
                        : p.featured
                          ? "Featured"
                          : "",
                  ]
                    .filter(Boolean)
                    .join(" · ")}
                </small>
              </span>
            </button>
            <span className="cat-col">
              {categories
                .filter((c) => p.categories.includes(c.id))
                .map((c) => c.name)
                .join(", ")}
            </span>
            <span className="price-col">{formatPrice(p.price)}</span>
            <Stock
              value={p.inStock}
              label={p.name + " stock status"}
              disabled={disabled}
              onChange={(v) => setStock(p, v)}
            />
            <IconButton
              label={"Edit " + p.name}
              disabled={disabled}
              onClick={() => open(p)}
            >
              <Pencil size={17} />
            </IconButton>
          </div>
        ))}
        {!items.length && (
          <div className="empty">
            <h3>{products.length ? "No matches" : "Add your first product"}</h3>
            {products.length > 0 && (
              <button
                className="underline"
                onClick={() => {
                  setQuery("");
                  setCat("all");
                  state("all");
                  setPage(0);
                }}
              >
                Clear filters
              </button>
            )}
          </div>
        )}
      </section>
      {items.length > size && (
        <div className="stock-pages">
          <label>
            Show
            <Select
              aria-label="Products per page"
              value={size}
              onChange={(e) => setSize(Number(e.target.value))}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
            </Select>
          </label>
          <button
            className="outline"
            disabled={shown.page === 0}
            onClick={() => setPage(shown.page - 1)}
          >
            Previous
          </button>
          <span>
            {shown.start}–{shown.end} of {items.length}
          </span>
          <button
            className="outline"
            disabled={shown.page >= shown.pages - 1}
            onClick={() => setPage(shown.page + 1)}
          >
            Next
          </button>
        </div>
      )}
    </>
  );
}
function Stock({ value, label, onChange, disabled }) {
  return (
    <div
      className={
        "stock-select " + (value === null ? "unknown" : value ? "yes" : "no")
      }
    >
      <Select
        aria-label={label}
        disabled={disabled}
        value={value === null ? "ask" : value ? "yes" : "no"}
        onChange={(e) =>
          onChange(e.target.value === "ask" ? null : e.target.value === "yes")
        }
      >
        <option value="ask">Check stock</option>
        <option value="yes">In stock</option>
        <option value="no">Out of stock</option>
      </Select>
    </div>
  );
}
function Field({
  label,
  value,
  onChange,
  limit = 90,
  area,
  required = false,
  help,
  ...opts
}) {
  const props = {
    value: value ?? "",
    required,
    onChange: (e) => onChange(e.target.value),
    maxLength: limit,
    ...opts,
  };
  return (
    <label className="field">
      <span>{label}</span>
      {area ? <textarea {...props} rows={area} /> : <input {...props} />}
      {help && <small>{help}</small>}
    </label>
  );
}
function Toggle({ label, value, onChange }) {
  return (
    <label className="check">
      <input
        type="checkbox"
        checked={value}
        onChange={(e) => onChange(e.target.checked)}
      />
      {label}
    </label>
  );
}
function Media({ label, image, onImage, uploading, wide = false, help }) {
  const [loading, busy] = useState(false),
    [error, err] = useState("");
  const ref = useRef(null);
  async function file(e) {
    const item = e.target.files?.[0];
    e.target.value = "";
    if (!item) return;
    err("");
    busy(true);
    uploading(1);
    try {
      const result = await uploadMedia(await preparePhoto(item), request);
      onImage(result.image);
    } catch (e) {
      err(e.message || "Choose a valid image.");
    } finally {
      busy(false);
      uploading(-1);
    }
  }
  return (
    <div className={"media-field" + (wide ? " wide-media" : "")}>
      {image ? (
        <img src={image} alt={label} />
      ) : (
        <span className="blank-img">
          <ImagePlus />
        </span>
      )}
      <div>
        <strong>{label}</strong>
        <small>
          {help ||
            "JPG, PNG, WebP or HEIC. Large photos are resized automatically."}
        </small>
        <input
          hidden
          ref={ref}
          onChange={file}
          type="file"
          accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
          aria-label={label}
        />
        <button
          type="button"
          className="underline"
          disabled={loading}
          onClick={() => ref.current.click()}
        >
          {loading ? "Uploading…" : image ? "Replace image" : "Upload image"}
        </button>
        {error && (
          <p className="media-error" role="alert">
            {error}
          </p>
        )}
      </div>
    </div>
  );
}
function CategoryPicker({ categories, value, onChange }) {
  const [open, setOpen] = useState(false);
  const ref = useRef(null);
  useEffect(() => {
    if (!open) return;
    const outside = (e) => {
      if (!ref.current?.contains(e.target)) setOpen(false);
    };
    document.addEventListener("pointerdown", outside);
    return () => document.removeEventListener("pointerdown", outside);
  }, [open]);
  const names = categories
    .filter((c) => value.includes(c.id))
    .map((c) => c.name);
  function toggle(id) {
    const on = value.includes(id);
    if (on && value.length === 1) return;
    onChange(
      categories
        .map((c) => c.id)
        .filter((c) => (c === id ? !on : value.includes(c))),
    );
  }
  return (
    <div
      className="field category-pick"
      ref={ref}
      onKeyDown={(e) => {
        // Escape closes the list without also closing the product editor.
        if (e.key === "Escape" && open) {
          e.preventDefault();
          e.stopPropagation();
          setOpen(false);
          ref.current.querySelector("button").focus();
        }
      }}
      onBlur={(e) => {
        if (e.relatedTarget && !ref.current.contains(e.relatedTarget))
          setOpen(false);
      }}
    >
      <span id="category-pick-label">Categories</span>
      <button
        type="button"
        className="category-pick-button"
        aria-haspopup="true"
        aria-expanded={open}
        aria-labelledby="category-pick-label category-pick-value"
        onClick={() => setOpen((o) => !o)}
      >
        <span id="category-pick-value">
          {names.join(", ") || "Choose categories"}
        </span>
        <ChevronDown size={16} aria-hidden />
      </button>
      {open && (
        <div className="category-pick-menu" role="group" aria-label="Categories">
          {categories.map((c) => {
            const on = value.includes(c.id);
            return (
              <label key={c.id}>
                <input
                  type="checkbox"
                  checked={on}
                  disabled={on && value.length === 1}
                  onChange={() => toggle(c.id)}
                />
                <span>{c.name}</span>
              </label>
            );
          })}
          <small>Keep at least one ticked.</small>
        </div>
      )}
    </div>
  );
}
function ProductEditor({
  initial,
  categories,
  original,
  disabled,
  uploading,
  error,
  saveProduct,
  cancel,
  remove,
  busy,
  uploads,
}) {
  const [p, set] = useState(initial),
    [ask, confirmDelete] = useState(false),
    [warning, warn] = useState("");
  const update = (k, v) => set((o) => ({ ...o, [k]: v }));
  const field = (k, label, rest) => (
    <Field
      label={label}
      value={p[k]}
      onChange={(v) => update(k, v)}
      {...rest}
    />
  );
  function close() {
    if (disabled) return;
    if (
      JSON.stringify(p) === JSON.stringify(initial) ||
      confirm("Discard your product changes?")
    )
      cancel();
  }
  function submit(e) {
    e.preventDefault();
    if (!p.image) return warn("Upload a product image before saving.");
    saveProduct({
      ...p,
      price: p.price === "" || p.price === null ? null : Number(p.price),
    });
  }
  return (
    <Modal
      label={original ? "Edit product" : "Add product"}
      onClose={close}
      styleName="product-editor"
    >
      <form onSubmit={submit}>
        <div className="editor-body">
          <Media
            label="Product photo"
            image={p.image}
            uploading={uploading}
            onImage={(v) => {
              update("image", v);
              warn("");
            }}
          />
          {field("name", "Product name", {
            required: true,
            limit: 100,
            placeholder: "e.g. SADOER sheet mask",
          })}
          <div className="two-fields">
            <CategoryPicker
              categories={categories}
              value={p.categories}
              onChange={(v) => update("categories", v)}
            />
            {field("size", "Size or pack quantity", {
              limit: 40,
              placeholder: "e.g. 25 ml or 1 dozen",
            })}
          </div>
          {field("price", "Price in naira (₦)", {
            type: "number",
            min: 0.01,
            step: 0.01,
            max: 10000000000,
            placeholder: "Leave empty for price on request",
          })}
          {field("description", "Description", { area: 3, limit: 850 })}
          <label className="field">
            <span>Stock status</span>
            <Stock
              value={p.inStock}
              label="Stock status"
              onChange={(v) => update("inStock", v)}
            />
            <small>
              Choose Check stock to take enquiries without promising
              availability.
            </small>
          </label>
          <div className="product-opts">
            <Toggle
              label="Visible in the shop"
              value={p.published}
              onChange={(v) => update("published", v)}
            />
            <Toggle
              label="Feature on homepage"
              value={p.featured}
              onChange={(v) => update("featured", v)}
            />
          </div>
          {initial.sample && (
            <div className="sample-edit">
              <Toggle
                label="This is a sample product"
                value={p.sample}
                onChange={(v) => update("sample", v)}
              />
              <small>
                Uncheck after verifying the photo, price and availability to
                list as real stock.
              </small>
            </div>
          )}
          {original &&
            (!ask ? (
              <button
                type="button"
                className="destruct"
                onClick={() => confirmDelete(true)}
              >
                <Trash2 size={17} />
                Delete product
              </button>
            ) : (
              <div className="delete-confirm">
                <p>Delete this product permanently?</p>
                <button
                  type="button"
                  className="destruct"
                  disabled={disabled}
                  onClick={remove}
                >
                  Yes, delete
                </button>
                <button type="button" onClick={() => confirmDelete(false)}>
                  Keep product
                </button>
              </div>
            ))}
        </div>
        <div className="editor-bottom">
          {(warning || error) && <Alert message={warning || error} />}
          <div className="save-actions">
            <button
              type="button"
              onClick={close}
              className="underline"
              disabled={disabled}
            >
              Cancel
            </button>
            <button className="btn" disabled={disabled}>
              {busy ? "Saving…" : uploads ? "Uploading…" : "Save product"}
            </button>
          </div>
        </div>
      </form>
    </Modal>
  );
}

function FilmField({
  film,
  title,
  original,
  uploading,
  onFilm,
  label = "Service video",
  help = "Use a short MP4 (H.264) up to 15 MB. The wholesale clip loops silently. Other videos open when tapped.",
}) {
  const [error, err] = useState(""),
    [pending, set] = useState(false);
  const ref = useRef();
  async function upload(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    err("");
    set(true);
    uploading(1);
    try {
      const result = await uploadMedia(await prepareFilm(file), request);
      onFilm(result.film);
    } catch (e) {
      err(e.message);
    } finally {
      set(false);
      uploading(-1);
    }
  }
  return (
    <div className="video-field">
      <strong>{label}</strong>
      <small>{help}</small>
      {film && (
        <video
          controls
          playsInline
          preload="metadata"
          src={film}
          aria-label={title + " preview"}
        />
      )}
      <input
        ref={ref}
        type="file"
        accept="video/mp4"
        hidden
        aria-label={title + " video"}
        onChange={upload}
      />
      <div>
        <button
          type="button"
          className="underline"
          disabled={pending}
          onClick={() => ref.current.click()}
        >
          {pending ? "Uploading…" : film ? "Replace video" : "Upload video"}
        </button>
        {film && (
          <button
            type="button"
            className="underline"
            disabled={pending}
            onClick={() => onFilm("")}
          >
            Remove video
          </button>
        )}
        {original && film !== original && (
          <button
            type="button"
            className="underline"
            disabled={pending}
            onClick={() => onFilm(original)}
          >
            Restore original
          </button>
        )}
      </div>
      {error && (
        <p role="alert" className="media-error">
          {error}
        </p>
      )}
    </div>
  );
}
function Homepage({
  banners,
  categories,
  services,
  shop,
  uploading,
  updateShop,
  updateList,
}) {
  return (
    <>
      <div className="admin-block">
        <h2>Homepage banners</h2>
        <p>
          The first visible banner opens by default. Shoppers can swipe or use
          the dots to see the others.
        </p>
        {banners.map((b, i) => {
          const set = (k, v) => updateList("banners", i, k, v);
          const linked = services.find(
            (s) => s.id === (serviceTarget(b.target) || "wholesale"),
          );
          return (
            <details className="banner-edit" key={i} open={i === 0}>
              <summary>
                <img src={b.image} alt="" />
                <strong>{b.title.replace("\n", " ")}</strong>
                <small>{b.visible ? "Visible" : "Hidden"}</small>
                <ChevronDown size={18} />
              </summary>
              <div className="banner-body">
                <Media
                  label="Banner photo"
                  wide
                  uploading={uploading}
                  image={b.image}
                  onImage={(v) => set("image", v)}
                  help="Use a wide photo (roughly 12∶5) with space for text on the left."
                />
                <FilmField
                  label="Play button video"
                  help={
                    "Plays when shoppers tap the round play button on this banner. Use a short MP4 (H.264) up to 15 MB. " +
                    (linked?.film
                      ? "Without one, the button plays the “" +
                        linked.title +
                        "” service video."
                      : "Without one, the play button is hidden.")
                  }
                  film={b.film || ""}
                  title={b.title.replace("\n", " ")}
                  uploading={uploading}
                  onFilm={(v) => set("film", v)}
                />
                <Field
                  area={2}
                  required
                  label="Headline"
                  limit={48}
                  value={b.title}
                  help="Use a short title with up to two lines."
                  onChange={(v) => set("title", v)}
                />
                <Field
                  area={2}
                  required
                  label="Description"
                  limit={150}
                  value={b.copy}
                  onChange={(v) => set("copy", v)}
                />
                <div className="two-fields">
                  <Field
                    label="Button text"
                    required
                    limit={30}
                    value={b.button}
                    onChange={(v) => set("button", v)}
                  />
                  <label className="field">
                    <span>Links to</span>
                    <Select
                      value={b.target}
                      onChange={(e) => set("target", e.target.value)}
                    >
                      <option value="all">Featured masks</option>
                      <optgroup label="Services">
                        {services
                          .filter((s) => s.visible)
                          .map((s) => (
                            <option
                              key={s.id}
                              value={
                                ["consultation", "community"].includes(s.id)
                                  ? s.id
                                  : "service:" + s.id
                              }
                            >
                              {s.title}
                            </option>
                          ))}
                      </optgroup>
                      <optgroup label="Categories">
                        {categories.map((c) => (
                          <option key={c.id} value={c.id}>
                            {c.name}
                          </option>
                        ))}
                      </optgroup>
                    </Select>
                  </label>
                </div>
                <Toggle
                  label="Show this banner"
                  value={b.visible}
                  onChange={(v) => set("visible", v)}
                />
              </div>
            </details>
          );
        })}
      </div>
      <div className="admin-block">
        <h2>Featured products</h2>
        <p>
          Tick “Feature on homepage” in the product editor to include an item
          here.
        </p>
        <Field
          label="Section heading"
          limit={50}
          required
          value={shop.featuredTitle}
          onChange={(v) => updateShop("featuredTitle", v)}
        />
      </div>
    </>
  );
}
function ShopForm({ shop, uploading, updateShop }) {
  const field = (key, label, limit, opts) => (
    <Field
      value={shop[key]}
      required={limit > 0}
      limit={Math.abs(limit)}
      label={label}
      onChange={(v) => updateShop(key, v)}
      {...opts}
    />
  );
  return (
    <>
      <div className="admin-block">
        <h2>Shop identity</h2>
        {field("name", "Business name", 80)}
        <div className="two-fields">
          {field("wordmark", "Wordmark", 12)}
          {field("tagline", "Line under the wordmark", 36)}
        </div>
        {field("motto", "Footer tagline", -90)}
        {field("notice", "Announcement above the menu", -140, {
          placeholder: "Leave blank to hide",
        })}
      </div>
      <div className="admin-block">
        <h2>Our store</h2>
        <Media
          label="Store photo"
          uploading={uploading}
          wide
          image={shop.image}
          onImage={(v) => updateShop("image", v)}
        />
        {field("title", "Heading", 80)}
        {field("story", "About the shop", 550, { area: 3 })}
        {field("area", "Store address", 180)}
        {field("hours", "Opening hours", 180)}
        {field("directions", "Google Maps link", -640, {
          type: "url",
          placeholder: "https://maps.app.goo.gl/…",
        })}
      </div>
      <div className="admin-block">
        <h2>Get in touch</h2>
        {field("phone", "Store phone number", 26, { type: "tel" })}
        {field("whatsapp", "WhatsApp number", -26, {
          type: "tel",
          placeholder: "+234",
          help: "Add a verified WhatsApp number with country code to enable bag enquiries. Leave blank for SMS, phone and copy-list options.",
        })}
        {field("booking", "Cal.com consultation link", -250, {
          type: "url",
          placeholder: "https://cal.com/your-name/consultation",
          help: "Optional. In Cal.com, open your consultation event and copy its link. Customers will pick a time right in the consultation panel. Leave blank to take bookings on WhatsApp only.",
        })}
        {field("tiktok", "TikTok link", -250, {
          type: "url",
          placeholder: "https://www.tiktok.com/@…",
        })}
        {field("facebook", "Facebook link", -250, {
          type: "url",
          placeholder: "https://www.facebook.com/…",
        })}
        {field("instagram", "Instagram link", -250, {
          type: "url",
          placeholder: "https://www.instagram.com/…",
        })}
      </div>
    </>
  );
}

function CategoryEditor({ draft, edit, disabled, updateList }) {
  const { categories, products, banners } = draft;
  const add = () => {
    const item = { id: "cat-" + crypto.randomUUID(), name: "" };
    edit((d) => ({ ...d, categories: [item, ...d.categories] }));
    requestAnimationFrame(() => document.getElementById(item.id)?.focus());
  };
  function remove(cat) {
    if (
      cat.name &&
      !confirm(
        "Remove “" +
          cat.name +
          "” from your categories? Save changes to apply.",
      )
    )
      return;
    edit((d) => ({
      ...d,
      categories: d.categories.filter((c) => c.id !== cat.id),
      products: d.products.map((p) =>
        p.categories.includes(cat.id)
          ? { ...p, categories: p.categories.filter((id) => id !== cat.id) }
          : p,
      ),
    }));
  }
  return (
    <div className="admin-block">
      <div className="edit-header">
        <h2>Shop filters</h2>
        <button
          type="button"
          className="btn"
          onClick={add}
          disabled={disabled || categories.length >= 100}
        >
          <Plus size={17} />
          Add category
        </button>
      </div>
      <p>
        Save a new category here, then choose it in Products. Renaming it keeps
        its products and links together.
      </p>
      {categories.map((cat, i) => {
        const count = products.filter((p) =>
          p.categories.includes(cat.id),
        ).length;
        const only = products.some(
          (p) => p.categories.length === 1 && p.categories[0] === cat.id,
        );
        const linked = banners.some((b) => b.target === cat.id);
        return (
          <div className="cat-entry" key={cat.id}>
            <Field
              label="Category name"
              id={cat.id}
              value={cat.name}
              limit={40}
              required
              placeholder="Enter a category name"
              onChange={(v) => updateList("categories", i, "name", v)}
            />
            <span>
              {count} {count === 1 ? "product" : "products"}
              {linked ? " · Banner link" : ""}
            </span>
            <IconButton
              label={"Remove " + (cat.name || "new category")}
              disabled={
                only || linked || disabled || categories.length === 1
              }
              onClick={() => remove(cat)}
            >
              <Trash2 size={17} />
            </IconButton>
          </div>
        );
      })}
      <small>
        To remove a category, first give products that are only in it another
        category and change any banners that link to it. Products that are also
        in other categories stay in those.
      </small>
    </div>
  );
}
function ServiceEditor({
  draft,
  edit,
  disabled,
  shop,
  services,
  uploading,
  updateShop,
  updateList,
}) {
  const [focus, select] = useState("");
  function append() {
    const item = {
      id: "srv-" + crypto.randomUUID(),
      title: "",
      copy: "",
      button: "Enquire now",
      image: shop.image,
      film: "",
      visible: true,
    };
    edit((d) => ({ ...d, services: [...d.services, item] }));
    select(item.id);
    requestAnimationFrame(() => {
      const details = document.getElementById(item.id);
      if (details) {
        details.open = true;
        details.querySelector("input")?.focus({ preventScroll: true });
        details.scrollIntoView({ block: "start" });
      }
    });
  }
  function remove(s) {
    if (s.title && !confirm("Remove “" + s.title + "”? Save changes to apply."))
      return;
    edit((d) => ({
      ...d,
      services: d.services.filter((row) => row.id !== s.id),
    }));
  }
  return (
    <>
      <div className="admin-block">
        <div className="edit-header">
          <h2>Service list</h2>
          <button
            type="button"
            disabled={disabled || services.length >= 50}
            className="btn"
            onClick={append}
          >
            <Plus size={17} />
            Add service
          </button>
        </div>
        {services.map((s, i) => {
          const set = (k, v) => updateList("services", i, k, v);
          const linked = draft.banners.some(
            (b) => serviceTarget(b.target) === s.id,
          );
          return (
            <details
              className="banner-edit service-edit"
              key={s.id}
              id={s.id}
              open={s.id === focus}
            >
              <summary>
                <img src={s.image} alt="" />
                <strong>{s.title || "New service"}</strong>
                <small>
                  {!s.visible ? "Hidden" : s.film ? "Video" : "Image"}
                </small>
                <ChevronDown size={18} />
              </summary>
              <div className="banner-body">
                <Field
                  label="Service title"
                  limit={52}
                  value={s.title}
                  required
                  onChange={(v) => set("title", v)}
                />
                <Media
                  label="Service photo"
                  uploading={uploading}
                  image={s.image}
                  onImage={(v) => set("image", v)}
                />
                <FilmField
                  film={s.film}
                  title={s.title}
                  original={
                    defaultStore.services.find((x) => x.id === s.id)?.film
                  }
                  uploading={uploading}
                  onFilm={(v) => set("film", v)}
                />
                <Field
                  label="Description"
                  area={4}
                  limit={340}
                  value={s.copy}
                  required
                  onChange={(v) => set("copy", v)}
                />
                <Field
                  label="Enquiry button"
                  limit={40}
                  value={s.button}
                  required
                  onChange={(v) => set("button", v)}
                />
                {linked ? (
                  <p className="form-help">
                    A homepage banner links here. Change its destination before
                    hiding this service.
                  </p>
                ) : (
                  <Toggle
                    label="Show on the website"
                    value={s.visible}
                    onChange={(v) => set("visible", v)}
                  />
                )}
                {!linked && s.id.startsWith("srv-") && (
                  <button
                    className="destruct"
                    disabled={disabled}
                    type="button"
                    onClick={() => remove(s)}
                  >
                    <Trash2 size={16} />
                    Remove service
                  </button>
                )}
              </div>
            </details>
          );
        })}
      </div>

      <div className="admin-block">
        <h2>Flyer and heading</h2>
        <Media
          label="Services flyer"
          image={shop.flyer}
          uploading={uploading}
          onImage={(v) => updateShop("flyer", v)}
        />
        <Toggle
          label="Show the flyer on the website"
          value={shop.showFlyer}
          onChange={(v) => updateShop("showFlyer", v)}
        />
        <Field
          label="Section heading"
          value={shop.categoryTitle}
          limit={50}
          required
          onChange={(v) => updateShop("categoryTitle", v)}
        />
      </div>
    </>
  );
}
