"use client";

import { useEffect, useState } from "react";
import { api, friendly } from "@/lib/client/api";
import { useBundle } from "@/lib/client/wedding";
import type { Venue } from "@/lib/client/types";
import { Field, Sheet, useConfirm, useToast } from "@/components/ui/kit";

/** Add or edit a venue. Calls onSaved with the venue id. */
export function VenueSheet({ open, onClose, venue, onSaved }: { open: boolean; onClose: () => void; venue?: Venue | null; onSaved?: (id: string) => void }) {
  const b = useBundle();
  const toast = useToast();
  const { confirm, node } = useConfirm();
  const [name, setName] = useState("");
  const [address, setAddress] = useState("");
  const [mapUrl, setMapUrl] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    if (!open) return;
    setName(venue?.name ?? "");
    setAddress(venue?.address ?? "");
    setMapUrl(venue?.map_url ?? "");
    setNotes(venue?.notes ?? "");
  }, [open, venue]);

  async function save() {
    if (!name.trim()) return toast("Please add the venue's name.", "error");
    if (mapUrl && !/^https:\/\//.test(mapUrl.trim())) return toast("The map link should start with https://", "error");
    setBusy(true);
    try {
      const body = { name: name.trim(), address: address.trim() || null, mapUrl: mapUrl.trim() || null, notes: notes.trim() || null };
      let id = venue?.id;
      if (venue) await api(`/api/w/${b.wedding.id}/venues/${venue.id}`, { method: "PATCH", body });
      else id = (await api<{ id: string }>(`/api/w/${b.wedding.id}/venues`, { body })).id;
      await b.refresh();
      toast("Venue saved");
      onSaved?.(id!);
      onClose();
    } catch (e) {
      toast(friendly(e), "error");
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={open} onClose={onClose} title={venue ? "Edit venue" : "Add a venue"}>
      <Field label="Name">{(id) => <input id={id} className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="City Palace" />}</Field>
      <Field label="Address">{(id) => <textarea id={id} className="input !min-h-[80px]" value={address} onChange={(e) => setAddress(e.target.value)} placeholder="Old City, Udaipur, Rajasthan" />}</Field>
      <Field label="Google Maps link" hint="Optional. Without it, guests get a map search for the name and address.">
        {(id) => <input id={id} className="input" inputMode="url" value={mapUrl} onChange={(e) => setMapUrl(e.target.value)} placeholder="https://maps.app.goo.gl/…" />}
      </Field>
      <Field label="Notes for guests">{(id) => <input id={id} className="input" value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Parking at Gate 2" />}</Field>
      <button className="btn btn-primary btn-block" disabled={busy} onClick={() => void save()}>{busy ? "Saving…" : "Save venue"}</button>
      {venue && (
        <button className="mt-3 w-full text-center text-sm text-danger" onClick={async () => {
          if (!(await confirm({ title: "Delete this venue?", body: "Functions at this venue will show no venue until you pick another.", action: "Delete", danger: true }))) return;
          try {
            await api(`/api/w/${b.wedding.id}/venues/${venue.id}`, { method: "DELETE" });
            await b.refresh();
            onClose();
          } catch (e) {
            toast(friendly(e), "error");
          }
        }}>Delete venue</button>
      )}
      {node}
    </Sheet>
  );
}
