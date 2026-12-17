import "./FeatureHub.css";
import { useLanguage } from "./i18n";

type FeatureHubProps = {
  onOpen: (target: string) => void;
  onOpenHomeSection: (sectionId: string) => void;
};

const cards = [
  { title: "Training Plan", description: "Turn your target olympiad into a steady weekly preparation plan.", image: "/feature-art/training-plan.svg", target: "roadmap" },
  { title: "Daily Problem", description: "Solve one carefully selected olympiad problem every day.", image: "/feature-art/daily-problem.svg", section: "daily-problem" },
  { title: "Weekly Challenge", description: "Test your ideas with a weekly problem and optional leaderboard.", image: "/feature-art/weekly-challenge.svg", section: "weekly-challenge" },
  { title: "Mock Contests", description: "Choose your own questions and practise under contest conditions.", image: "/feature-art/mock-contests.svg", section: "mock-contest" },
  { title: "My Problem Sets", description: "Build focused private collections from the problem bank.", image: "/feature-art/problem-sets.svg", target: "sets" },
  { title: "Community", description: "Discover and copy useful public collections from other students.", image: "/feature-art/community.svg", target: "community" },
  { title: "Solution Notebook", description: "Write proofs, sketch constructions, and keep your work organised.", image: "/feature-art/notebook.svg", target: "notebooks" },
  { title: "Moderation", description: "Review your community role and help maintain a useful space.", image: "/feature-art/moderation.svg", target: "moderation" },
];

export default function FeatureHub({ onOpen, onOpenHomeSection }: FeatureHubProps) {
  const { t } = useLanguage();
  return (
    <section className="oi-feature-hub">
      <header className="oi-feature-hub-heading">
        <span className="oi-eyebrow">{t("YOUR TRAINING SPACE")}</span>
        <h1>{t("Training")}</h1>
        <p>{t("Choose a tool for your next step in olympiad mathematics.")}</p>
      </header>
      <div className="oi-feature-hub-grid">
        {cards.map((card) => (
          <button
            className="oi-feature-hub-card"
            key={card.title}
            type="button"
            onClick={() => card.target ? onOpen(card.target) : onOpenHomeSection(card.section || "daily-problem")}
          >
            <span className="oi-feature-hub-media">
              <img src={card.image} alt="" loading="eager" decoding="async" />
              <span className="oi-feature-hub-open" aria-hidden="true">↗</span>
            </span>
            <span className="oi-feature-hub-copy">
              <strong>{t(card.title)}</strong>
              <small title={t(card.description)}>{t(card.description)}</small>
            </span>
          </button>
        ))}
      </div>
    </section>
  );
}
