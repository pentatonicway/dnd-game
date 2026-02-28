import type { Character } from '@/types';

interface CharacterCardProps {
  character: Character;
}

export default function CharacterCard({ character }: CharacterCardProps) {
  return (
    <div className="rounded-lg border p-4 shadow-sm">
      <h2 className="text-xl font-bold capitalize">{character.class}</h2>
      <p className="text-sm text-gray-500">Level {character.level}</p>
      <div className="mt-2">
        <span className="text-sm">
          HP: {character.hp_current} / {character.hp_max}
        </span>
      </div>
    </div>
  );
}
