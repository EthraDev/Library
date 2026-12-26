import { Fragment } from "react";
import { Link } from "react-router-dom";
import { authorUrl, splitAuthors } from "../services/authorService";
import "../styles/AuthorDetails.css";

export default function AuthorLinks({ authors, fallback = "Auteur non renseigné" }: {
  authors?: string | string[];
  fallback?: string;
}) {
  const names = splitAuthors(authors);
  if (!names.length) return <>{fallback}</>;
  return <>{names.map((name, index) => <Fragment key={name}>
    {index > 0 && ", "}
    <Link to={authorUrl(name)} className="runelia-author-link" title={`Découvrir ${name}`}>
      {name}
    </Link>
  </Fragment>)}</>;
}
